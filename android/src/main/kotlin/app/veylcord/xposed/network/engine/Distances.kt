package app.veylcord.xposed.network.engine

import java.io.IOException
import java.net.Inet6Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutionException
import okio.ByteString.Companion.toByteString

/**
 * Finds out how many hops away servers are, so a decoy can expire between the filtering equipment and the server.
 *
 * It opens connections that only survive a limited number of hops, and looks for the lowest number that gets through.
 * Nothing is sent over them.
 */
internal class Distances(private val tuning: SocketTuning, private val workers: Workers) {
    private val known = ConcurrentHashMap<String, Int>()

    /** Blocks while it measures. Servers with nearly the same address are the same distance away. */
    fun to(address: InetAddress, port: Int): Int {
        val key = address.address.toByteString(0, if (address is Inet6Address) 6 else 3).hex()
        known[key]?.let { return it }
        val distance = try {
            measure(address, port)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
            null
        }
        return distance?.also { known[key] = it } ?: FALLBACK
    }

    /** Forgets the paths of the previous network. */
    fun reset() = known.clear()

    private fun measure(address: InetAddress, port: Int): Int? {
        val startedAt = System.nanoTime()
        val enough = closest(address, port, STEP..MAX step STEP, MAX_TIMEOUT_MS) ?: return null
        // Some routers on the way don't say that a connection expired, so there's nothing to do but wait for those.
        val elapsed = (System.nanoTime() - startedAt) / 1_000_000
        val timeout = elapsed.toInt().coerceIn(MIN_TIMEOUT_MS, MAX_TIMEOUT_MS)
        return closest(address, port, enough - STEP + 1 until enough, timeout) ?: enough
    }

    /** The lowest of [hops] that connects. */
    private fun closest(address: InetAddress, port: Int, hops: Iterable<Int>, timeoutMs: Int): Int? = hops
        .map { it to workers.submit { connects(address, port, it, timeoutMs) } }
        .filter { (_, attempt) ->
            try {
                attempt.get()
            } catch (_: ExecutionException) {
                false
            }
        }
        .minOfOrNull { (hops) -> hops }

    private fun connects(address: InetAddress, port: Int, hops: Int, timeoutMs: Int): Boolean = try {
        OwnSocket().use {
            // Sockets only exist once something is set on them.
            it.tcpNoDelay = true
            tuning.limitHops(it, hops, address)
            it.connect(InetSocketAddress(address, port), timeoutMs)
        }
        true
    } catch (_: IOException) {
        false
    }

    private companion object {
        const val STEP = 4
        const val MAX = 28

        /** Past the first routers of nearly every internet provider, and before nearly every server. */
        const val FALLBACK = 6
        const val MIN_TIMEOUT_MS = 200
        const val MAX_TIMEOUT_MS = 1_000
    }
}
