package app.veylcord.xposed.network

import android.annotation.SuppressLint
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.system.ErrnoException
import android.system.Int64Ref
import android.system.Os
import android.system.OsConstants
import androidx.annotation.ChecksSdkIntAtLeast
import androidx.annotation.RequiresApi
import app.veylcord.Logger
import app.veylcord.xposed.network.engine.SocketTuning
import java.io.File
import java.io.FileDescriptor
import java.io.IOException
import java.io.RandomAccessFile
import java.net.Inet6Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocketFactory

/** Sets socket options with the platform's own system call wrappers. */
internal object AndroidSocketTuning : SocketTuning {
    /** The kernel goes back to the default for this value. */
    private const val DEFAULT_HOPS = -1

    /**
     * Before Android 10, [ParcelFileDescriptor.fromSocket] didn't duplicate the descriptor,
     * so the socket would get closed along with the [ParcelFileDescriptor].
     */
    @get:ChecksSdkIntAtLeast(api = Build.VERSION_CODES.Q)
    override val canLimitHops = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
    override val canSendDecoys get() = canLimitHops

    /** Enough for the packets to leave the device, and well before the system repeats them. */
    private const val DECOY_MS = 50L

    override fun limitHops(socket: Socket, hops: Int?, address: InetAddress) {
        if (!canLimitHops) throw IOException("Unsupported")
        withDescriptor(socket) { setHops(it, hops, address) }
    }

    /**
     * `sendfile` doesn't copy the file: the system keeps referring to it until the server confirms what it got. Whatever
     * is in the file by the time something has to be sent again is what goes out then.
     */
    override fun sendDecoy(socket: Socket, decoy: ByteArray, real: ByteArray, hops: Int) {
        require(decoy.size == real.size)
        if (!canLimitHops) throw IOException("Unsupported")
        withDescriptor(socket) { descriptor ->
            withFile { file ->
                writeAt0(file, decoy)
                setHops(descriptor, hops, socket.inetAddress)
                try {
                    val sent = Os.sendfile(descriptor, file, Int64Ref(0), decoy.size.toLong())
                    if (sent != decoy.size.toLong()) throw IOException("Sent only a part")
                    Thread.sleep(DECOY_MS)
                } finally {
                    // In this order: the real one may expire as well, but the decoy must not arrive.
                    writeAt0(file, real)
                    setHops(descriptor, null, socket.inetAddress)
                }
            }
        }
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun setHops(descriptor: FileDescriptor, hops: Int?, address: InetAddress) {
        val (level, option) =
            if (address is Inet6Address) OsConstants.IPPROTO_IPV6 to OsConstants.IPV6_UNICAST_HOPS
            else OsConstants.IPPROTO_IP to OsConstants.IP_TTL
        Os.setsockoptInt(descriptor, level, option, hops ?: DEFAULT_HOPS)
    }

    private fun writeAt0(file: FileDescriptor, bytes: ByteArray) {
        if (Os.pwrite(file, bytes, 0, bytes.size, 0) != bytes.size) throw IOException("Wrote only a part")
    }

    /** Runs [block] with an empty file that only exists until then, in memory where the system has those. */
    private inline fun withFile(block: (FileDescriptor) -> Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val file = Os.memfd_create("veylcord", 0)
            try {
                block(file)
            } finally {
                Os.close(file)
            }
        } else {
            val path = File.createTempFile("veylcord", null)
            RandomAccessFile(path, "rw").use {
                path.delete()
                block(it.fd)
            }
        }
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private inline fun withDescriptor(socket: Socket, block: (FileDescriptor) -> Unit) {
        val descriptor = ParcelFileDescriptor.fromSocket(socket) ?: throw IOException("The socket has no descriptor")
        descriptor.use {
            try {
                block(it.fileDescriptor)
            } catch (e: ErrnoException) {
                throw IOException(e)
            }
        }
    }

    /** Ports of this process that were connected to the proxy when it last looked. Each is only good for one answer. */
    private val ownPorts = mutableSetOf<Int>()
    private var ownPortsAt = 0L

    /**
     * Whether the connection from this port on the device to the [proxyPort] comes from this process.
     *
     * Looking through all of the process's descriptors takes a while, and the app opens many connections at once. So each
     * look finds all of them, and the ones that were waiting for it don't have to look again.
     */
    @Synchronized
    fun isOwnConnection(port: Int, proxyPort: Int): Boolean {
        // After that, a port may belong to someone else.
        if (SystemClock.elapsedRealtime() - ownPortsAt > OWN_PORTS_MS) ownPorts.clear()
        if (ownPorts.remove(port)) return true

        ownPorts.clear()
        File(DESCRIPTORS).list().orEmpty().mapNotNullTo(ownPorts) { portConnectedTo(proxyPort, it) }
        // Not before, as on a slow device, it would be outdated already.
        ownPortsAt = SystemClock.elapsedRealtime()
        return ownPorts.remove(port)
    }

    private fun portConnectedTo(proxyPort: Int, descriptor: String): Int? = try {
        if (!Os.readlink("$DESCRIPTORS/$descriptor").startsWith("socket:")) null
        else ParcelFileDescriptor.fromFd(descriptor.toInt()).use {
            val local = Os.getsockname(it.fileDescriptor) as? InetSocketAddress
            // Most aren't connected to anything on this device, and asking those for the other end costs an exception.
            if (local?.address?.isLoopbackAddress != true || local.port == proxyPort) return null
            val remote = Os.getpeername(it.fileDescriptor) as? InetSocketAddress
            local.port.takeIf { remote?.port == proxyPort && remote.address.isLoopbackAddress }
        }
    } catch (_: ErrnoException) {
        // Closed in the meantime, or not connected.
        null
    } catch (_: IOException) {
        null
    }

    private const val DESCRIPTORS = "/proc/self/fd"
    private const val OWN_PORTS_MS = 500L
}

/**
 * Android's TLS stack either wraps a socket's streams or writes to its file descriptor. The engine can only adjust what
 * goes through the streams.
 *
 * - Android 11 and above wrap the streams by default.
 * - Android 8 to 10 can, but have to be told to ([preferStreams]).
 * - Android 7 always writes to the descriptor, so only lookups can be helped there.
 */
internal object TlsStack {
    /** Whether [preferStreams] is needed. Factories remember the choice from when they were created. */
    val needsPreference = Build.VERSION.SDK_INT in Build.VERSION_CODES.O..Build.VERSION_CODES.Q

    /**
     * Makes TLS socket factories that are created from now on wrap streams. Encryption and validation are the same.
     *
     * Lint checks against the newest Android version, but this only runs on versions up to Android 10.
     * If one of those blocks the call too, there's no such method, and nothing changes.
     */
    @SuppressLint("BlockedPrivateApi")
    fun preferStreams(log: Logger) {
        if (!needsPreference) return
        try {
            Class.forName("com.android.org.conscrypt.OpenSSLSocketFactoryImpl")
                .getDeclaredMethod("setUseEngineSocketByDefault", Boolean::class.javaPrimitiveType)
                .apply { isAccessible = true }
                .invoke(null, true)
        } catch (e: ReflectiveOperationException) {
            // The engine notices by itself that it has no effect, and says so.
            log.w("Couldn't switch the TLS stack to streams", e)
        }
    }

    /** A new factory with the default trust store, and the host app's network security configuration. */
    fun newSocketFactory(): SSLSocketFactory =
        SSLContext.getInstance("TLS").apply { init(null, null, null) }.socketFactory
}
