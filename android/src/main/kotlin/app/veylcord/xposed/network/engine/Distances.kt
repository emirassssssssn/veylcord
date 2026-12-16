package app.veylcord.xposed.network.engine

import java.io.IOException
import java.net.Inet6Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import okio.ByteString.Companion.toByteString

/**
 * Finds out how many hops away servers are, so a decoy can expire between the filtering equipment and the server.
 *
 * It opens connections that only survive a limited number of hops, and looks for the lowest number that gets through.
 * Nothing is sent over them.
 */
internal class Distances(private val tuning: SocketTuning, private val workers: Workers) {
    private val known = ConcurrentHashMap<String, CompletableFuture<Int>>()

    /**
     * Blocks while it measures, which takes about as long as three connections. Servers with similar addresses are the
     * same distance away, as they belong to the same network.
     */
    fun to(address: InetAddress, port: Int): Int {
        val key = address.address.toByteString(0, if (address is Inet6Address) 4 else 2).hex()
        val own = CompletableFuture<Int>()
        known.putIfAbsent(key, own)?.let { return it.get() }

        var distance: Int? = null
        try {
            distance = measure(address, port)
        } finally {
            // Nothing got through, but that may be different in a moment.
            if (distance == null) known.remove(key, own)
            own.complete(distance ?: FALLBACK)
        }
        return distance ?: FALLBACK
    }

    /** Forgets the paths of the previous network. */
    fun reset() = known.clear()

    /** A number of hops that got through, and how long to wait for others that might. */
    private class Reached(val hops: Int, val enoughNanos: Long)

    private fun measure(address: InetAddress, port: Int): Int? {
        val far = closest(address, port, STEP..MAX step STEP, TIMEOUT_MS * NANOS) ?: return null
        val near = closest(address, port, far.hops - STEP + 1 until far.hops, far.enoughNanos)
        return (near ?: far).hops
    }

    /**
     * The lowest of [hops] that connects. Not all routers on the way say that a connection expired, so it doesn't wait for
     * those: what gets through at all takes about as long as the first one that did.
     */
    private fun closest(address: InetAddress, port: Int, hops: Iterable<Int>, patienceNanos: Long): Reached? {
        val results = LinkedBlockingQueue<Pair<Int, Boolean>>()
        val attempts = Cancellation()
        val startedAt = System.nanoTime()
        var left = 0
        for (count in hops) {
            left++
            workers.submit { results += count to connects(address, port, count, attempts) }
        }

        var closest: Int? = null
        var patience = patienceNanos
        try {
            while (left-- > 0) {
                val remaining = startedAt + patience - System.nanoTime()
                val (count, connected) = results.poll(remaining, TimeUnit.NANOSECONDS) ?: break
                if (!connected) continue
                if (closest == null) patience = (System.nanoTime() - startedAt) * 3 / 2 + MARGIN_MS * NANOS
                closest = minOf(closest ?: count, count)
            }
        } finally {
            attempts.cancel()
        }
        return closest?.let { Reached(it, patience) }
    }

    private fun connects(address: InetAddress, port: Int, hops: Int, cancellation: Cancellation): Boolean = try {
        val socket = cancellation.register(OwnSocket())
        try {
            // Sockets only exist once something is set on them.
            socket.tcpNoDelay = true
            tuning.limitHops(socket, hops, address)
            socket.connect(InetSocketAddress(address, port), TIMEOUT_MS.toInt())
        } finally {
            cancellation.release(socket)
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
        const val TIMEOUT_MS = 1_500L
        const val MARGIN_MS = 60L
        const val NANOS = 1_000_000L
    }
}
