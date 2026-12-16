package app.veylcord.xposed.network.engine

import java.io.FilterInputStream
import java.io.FilterOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.Socket

/** A connection of the engine itself, which the hooks leave alone. */
internal open class OwnSocket : Socket()

/** What Java has no API for. */
internal interface SocketTuning {
    /** Whether [limitHops] works on this device. */
    val canLimitHops: Boolean

    /** Whether [sendDecoy] works on this device. */
    val canSendDecoys: Boolean

    /**
     * Limits how many hops the packets sent from now on survive, or lifts the limit with null.
     *
     * @param address What the socket is or will be connected to.
     */
    @Throws(IOException::class)
    fun limitHops(socket: Socket, hops: Int?, address: InetAddress = socket.inetAddress)

    /**
     * Sends [decoy] with limited hops, so it doesn't arrive. The system then sends [real], which has the same size,
     * in its place, as it does with everything that gets lost.
     */
    @Throws(IOException::class)
    fun sendDecoy(socket: Socket, decoy: ByteArray, real: ByteArray, hops: Int)

    object None : SocketTuning {
        override val canLimitHops = false
        override val canSendDecoys = false
        override fun limitHops(socket: Socket, hops: Int?, address: InetAddress) = throw IOException("Unsupported")
        override fun sendDecoy(socket: Socket, decoy: ByteArray, real: ByteArray, hops: Int) =
            throw IOException("Unsupported")
    }
}

/** Sends ClientHellos the way a [Strategy] wants. */
internal class Desync(private val tuning: SocketTuning, private val distanceTo: (InetAddress, port: Int) -> Int) {
    constructor(tuning: SocketTuning, distances: Distances) : this(tuning, distances::to)

    fun supports(strategy: Strategy) = when (strategy.trick) {
        Trick.DISORDER -> tuning.canLimitHops
        Trick.DECOY -> tuning.canSendDecoys
        Trick.URGENT, null -> true
    }

    /** Sends what [Strategy.segment] returned. */
    fun send(socket: Socket, out: OutputStream, strategy: Strategy, segments: List<ByteArray>) {
        val tricky = if (supports(strategy)) segments.size - 2 else -1
        val decoy = if (strategy.trick == Trick.DECOY && tricky >= 0) Decoy.clientHello(segments[tricky].size) else null
        // Takes a while the first time, so it can't wait until the connection is in the middle of something.
        val hops = if (decoy != null) distanceTo(socket.inetAddress, socket.port) - strategy.decoyMargin else 0

        // With Nagle's algorithm on, the system would hold back and merge the later segments.
        val noDelay = socket.tcpNoDelay
        socket.tcpNoDelay = true

        segments.forEachIndexed { index, segment ->
            when (strategy.trick.takeIf { index == tricky }) {
                null -> out.write(segment)

                Trick.DISORDER -> {
                    tuning.limitHops(socket, 1)
                    try {
                        out.write(segment)
                    } finally {
                        tuning.limitHops(socket, null)
                    }
                }

                Trick.DECOY ->
                    if (decoy == null) out.write(segment)
                    else tuning.sendDecoy(socket, decoy, segment, hops.coerceAtLeast(1))

                Trick.URGENT -> {
                    out.write(segment)
                    socket.sendUrgentData(0)
                }
            }
        }
        out.flush()

        if (!noDelay) socket.tcpNoDelay = false
    }
}

/**
 * Applies a [Strategy] to the first bytes written, if they are a TLS ClientHello.
 * Everything after them passes through untouched, as does every other protocol.
 */
internal class DesyncOutputStream(
    out: OutputStream,
    private val socket: Socket,
    private val desync: Desync,
    private val strategy: () -> Strategy,
    /** Called before a ClientHello is sent, with whether the strategy changed how. */
    private val onClientHello: (desynced: Boolean) -> Unit,
) : FilterOutputStream(out) {
    private var started = false

    override fun write(b: Int) {
        started = true
        out.write(b)
    }

    override fun write(b: ByteArray, off: Int, len: Int) {
        if (started || len == 0) return out.write(b, off, len)
        started = true

        val hello = ClientHello.parse(b, off, len) ?: return out.write(b, off, len)
        val strategy = strategy()
        val segments = strategy.segment(hello, b, off, len)
        onClientHello(segments != null)
        if (segments == null) out.write(b, off, len) else desync.send(socket, out, strategy, segments)
    }
}

/** Reports how the first read ends, which tells whether a handshake got an answer. Passes everything through. */
internal class FirstReadInputStream(
    input: InputStream,
    private val onFirstRead: (error: Throwable?) -> Unit,
) : FilterInputStream(input) {
    private var done = false

    override fun read(): Int = if (done) `in`.read() else observe { `in`.read() }

    override fun read(b: ByteArray, off: Int, len: Int): Int =
        if (done || len == 0) `in`.read(b, off, len) else observe { `in`.read(b, off, len) }

    private inline fun observe(read: () -> Int): Int {
        done = true
        val count = try {
            read()
        } catch (e: IOException) {
            onFirstRead(e)
            throw e
        }
        onFirstRead(if (count < 0) IOException("Closed without an answer") else null)
        return count
    }
}
