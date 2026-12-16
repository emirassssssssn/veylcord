package app.veylcord.xposed.network

import android.os.Looper
import app.veylcord.xposed.hook
import app.veylcord.xposed.method
import app.veylcord.xposed.network.engine.Desync
import app.veylcord.xposed.network.engine.DesyncOutputStream
import app.veylcord.xposed.network.engine.FirstReadInputStream
import app.veylcord.xposed.network.engine.NetworkEngine
import app.veylcord.xposed.network.engine.OwnSocket
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.Socket
import java.util.Collections
import java.util.WeakHashMap

/**
 * Puts the [NetworkEngine] between the host app and Java's sockets and lookups.
 *
 * This covers what doesn't go through the proxy (see [ProxySettings]), because it was told not to use any or was set up
 * before there was one. It only hooks public platform APIs, inside the host app's process, so other apps are out of reach.
 */
internal class SocketHooks(private val engine: NetworkEngine, private val desync: Desync) {
    /** Sockets that sent a ClientHello and wait for the answer. */
    private val handshakes: MutableSet<Socket> = Collections.synchronizedSet(Collections.newSetFromMap(WeakHashMap()))

    fun install() {
        Socket::class.java.method("getOutputStream").hook {
            after {
                val socket = thisObject as Socket
                val out = result as? OutputStream ?: return@after
                if (socket.isExempt) return@after
                result = DesyncOutputStream(out, socket, desync, { engine.plan.strategy }) { desynced ->
                    handshakes += socket
                    engine.onClientHello(desynced)
                }
            }
        }

        Socket::class.java.method("getInputStream").hook {
            after {
                val socket = thisObject as Socket
                val input = result as? InputStream ?: return@after
                if (socket.isExempt) return@after
                result = FirstReadInputStream(input) { error ->
                    // The app closing the socket is no failure.
                    if (handshakes.remove(socket) && (error == null || !socket.isClosed)) engine.onFirstAnswer(error)
                }
            }
        }

        hookLookup("getAllByName", { (it as Array<*>).filterIsInstance<InetAddress>() }, { it.toTypedArray() })
        hookLookup("getByName", { listOf(it as InetAddress) }, { it.first() })
    }

    private fun hookLookup(
        name: String,
        unwrap: (Any) -> List<InetAddress>,
        wrap: (List<InetAddress>) -> Any,
    ) {
        InetAddress::class.java.method(name, String::class.java).hook {
            before {
                val host = args[0] as? String ?: return@before
                if (!shouldHandle(host)) return@before
                engine.awaitReady()
                engine.lookup(host)?.let { result = wrap(it) }
            }
            after {
                val host = args[0] as? String ?: return@after
                if (!shouldHandle(host)) return@after
                val answer = if (throwable == null) result?.let(unwrap) else null
                engine.correctLookup(host, answer)?.let { result = wrap(it) }
            }
        }
    }

    private companion object {
        /** The engine's own connections, and ones that don't leave the device. */
        val Socket.isExempt get() = this is OwnSocket || inetAddress?.isLoopbackAddress != false

        /** Whether this is a lookup on the internet. The system refuses those on the main thread, so leave them to it. */
        fun shouldHandle(host: String): Boolean {
            if (AndroidNetworkEnvironment.engineLookup.get() == true) return false
            if (Looper.myLooper() == Looper.getMainLooper()) return false
            return NetworkEngine.isPublicName(host)
        }
    }
}
