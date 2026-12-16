package app.veylcord.xposed.network.engine

import java.io.IOException
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.atomic.AtomicReference

/**
 * Gets the app's TLS connections through, however many attempts that takes.
 *
 * Until the server answers, all it got is a ClientHello. That has no effect yet, so it can be sent more than once. If an
 * attempt fails, or takes longer than it should, the next one starts on a new connection, in another way and to another
 * address. The first answer wins, and the app only ever sees one connection.
 */
internal class Dialer(
    private val engine: NetworkEngine,
    private val desync: Desync,
    private val workers: Workers,
) {
    /** A new connection, how long it took to make, and all [addresses] that it was chosen from. */
    class Connected(val socket: Socket, val durationMs: Long, val addresses: List<InetAddress>)

    /** A connection where the server answered with [bytes], if it's one where the server has to answer first. */
    class Answered(val socket: Socket, val bytes: ByteArray)

    private class Attempt(val index: Int, val strategy: Strategy) {
        /** In nanoseconds, or null if it wasn't sent. */
        @Volatile
        var sentAt: Long? = null

        @Volatile
        var answeredAt = 0L

        @Volatile
        var failed = false
    }

    /** Not an answer that a TLS server gives if it wants to go on. */
    private class RefusedException : IOException("Refused")

    /**
     * Connects to whichever address of the [host] answers first. If none does for a while, it looks for others.
     *
     * @throws IOException if there was no answer from any.
     */
    fun connect(host: String, port: Int): Connected {
        val known = try {
            engine.resolve(host)
        } catch (_: IOException) {
            emptyList()
        }
        val connected = try {
            workers.race(listOf(false, true), { OTHERWISE_MS }, Cancellation(), ::discard) { otherwise, own ->
                val others = if (otherwise) engine.resolveOtherwise(host).orEmpty() - known.toSet() else known
                connect(others, port, own)
            }
        } catch (e: ConnectionException) {
            engine.onFirstAnswer(e, host)
            throw e
        }
        if (connected.socket.inetAddress !in known) engine.onWrongAddresses(host)
        return connected
    }

    /** Earlier addresses get a head start. The result doesn't belong to the [cancellation] anymore. */
    private fun connect(addresses: List<InetAddress>, port: Int, cancellation: Cancellation): Connected {
        if (addresses.isEmpty()) throw ConnectionException(Failure.LOOKUP)
        val candidates = addresses.take(MAX_ADDRESSES)
        return workers.race(candidates, { CONNECT_STAGGER_MS }, cancellation, ::discard) { address, own ->
            val socket = own.register(OwnSocket())
            val startedAt = System.nanoTime()
            try {
                socket.connect(InetSocketAddress(address, port), CONNECT_TIMEOUT_MS)
                socket.tcpNoDelay = true
            } catch (e: IOException) {
                own.release(socket)
                throw ConnectionException(Failure.UNREACHABLE, e)
            }
            if (!own.keep(socket)) throw ConnectionException(Failure.CANCELLED)
            Connected(socket, (System.nanoTime() - startedAt) / NANOS, addresses)
        }
    }

    private fun discard(connected: Connected) {
        runCatching { connected.socket.close() }
    }

    /**
     * Sends what the app sent first, and waits for the server's answer.
     *
     * @param first A connection to the [host].
     * @return null if there was no answer. The connection is closed then.
     */
    fun exchange(host: String, first: Connected, start: ByteArray): Answered? {
        val hello = ClientHello.parse(start, 0, start.size)
        if (hello == null) {
            // Not TLS, so there's nothing to adjust, and no telling who has to speak next.
            first.socket.getOutputStream().write(start)
            return Answered(first.socket, ByteArray(0))
        }
        // Whatever comes after the ClientHello may have an effect, so it's only sent once.
        val message = start.copyOf(minOf(hello.recordEnd, start.size))
        val rest = start.copyOfRange(message.size, start.size)

        val attempts = engine.strategiesFor(host).mapIndexed(::Attempt)
        val adjusted = attempts.first().strategy.segment(hello, message, 0, message.size) != null
        engine.onClientHello(adjusted, proxied = true)

        val answered = race(host, attempts, first, hello, message) ?: return null
        try {
            if (rest.isNotEmpty()) answered.socket.getOutputStream().write(rest)
            answered.socket.soTimeout = 0
        } catch (e: IOException) {
            answered.socket.close()
            throw e
        }
        return answered
    }

    private fun race(
        host: String,
        attempts: List<Attempt>,
        first: Connected,
        hello: ClientHello,
        message: ByteArray,
    ): Answered? {
        // Maybe it was the wrong address. Asking someone else about it can't hold up the attempts, though.
        val askUntil by lazy { System.nanoTime() + LOOKUP_MS * NANOS }
        fun addresses(): List<InetAddress> {
            val remainingMs = maxOf(askUntil - System.nanoTime(), 0) / NANOS
            return engine.resolveOtherwise(host, remainingMs) ?: first.addresses
        }

        val refusals = Cancellation()
        val refused = AtomicReference<Answered>()

        fun run(attempt: Attempt, own: Cancellation): Pair<Attempt, Answered> {
            val socket = own.register(
                if (attempt.index == 0) first.socket
                else connect(addresses().rotate(attempt.index), first.socket.port, own).socket
            )
            try {
                // Without other attempts, the app decides how long to wait.
                if (attempts.size > 1) socket.soTimeout = ANSWER_TIMEOUT_MS
                val answered = Answered(socket, exchange(socket, attempt, hello, message))
                if (!own.keep(socket)) throw ConnectionException(Failure.CANCELLED)
                if (answered.bytes[0] == CONTENT_TYPE_HANDSHAKE) return attempt to answered
                refusals.register(socket)
                refused.set(answered)
                throw RefusedException()
            } catch (e: IOException) {
                attempt.failed = !own.isCancelled
                if (e !is RefusedException) own.release(socket)
                throw e
            }
        }

        try {
            val (winner, answered) = workers.race(
                attempts, { patience(it.strategy, first.durationMs) }, Cancellation(),
                discard = { (_, late) -> runCatching { late.socket.close() } },
                attempt = ::run,
            )
            report(host, attempts, winner)
            if (answered.socket.inetAddress !in first.addresses) engine.onWrongAddresses(host)
            return answered
        } catch (e: ConnectionException) {
            engine.onFirstAnswer(e, host)
            // An alert or a block page. As there's nothing better, the app should see it.
            return refused.get()?.takeIf { refusals.keep(it.socket) }
        } finally {
            refusals.cancel()
        }
    }

    private fun exchange(socket: Socket, attempt: Attempt, hello: ClientHello, message: ByteArray): ByteArray {
        val strategy = attempt.strategy
        val segments = strategy.segment(hello, message, 0, message.size)
        val out = socket.getOutputStream()
        if (segments == null) out.write(message) else desync.send(socket, out, strategy, segments)
        attempt.sentAt = System.nanoTime()

        val buffer = ByteArray(BUFFER)
        val size = socket.getInputStream().read(buffer)
        if (size <= 0) throw IOException("Closed without an answer")
        attempt.answeredAt = System.nanoTime()
        val answer = buffer.copyOf(size)
        if (strategy.trick == Trick.DECOY && ServerHello.isForSomeoneElse(answer, message)) {
            throw IOException("The decoy got through")
        }
        return answer
    }

    /** Tells the engine who won, and who lost although there was enough time. */
    private fun report(host: String, attempts: List<Attempt>, winner: Attempt) {
        val enough = (winner.answeredAt - winner.sentAt!!) * 2 + MARGIN_MS * NANOS
        val unanswered = attempts.filter {
            it !== winner && (it.failed || it.sentAt?.let { sentAt -> winner.answeredAt - sentAt > enough } == true)
        }
        engine.onAnswer(host, winner.strategy, unanswered.mapTo(mutableSetOf()) { it.strategy })
    }

    /** How long to wait for an answer before the next attempt starts as well. An answer usually takes one round trip. */
    private fun patience(strategy: Strategy, roundTripMs: Long): Long {
        // The system has to find out first that something didn't arrive, and then sends it again.
        val repetition = if (strategy.trick == Trick.DISORDER || strategy.trick == Trick.DECOY) 500 else 0
        val least = if (strategy == Strategy.DIRECT) MIN_DIRECT_PATIENCE_MS else MIN_PATIENCE_MS
        return (4 * roundTripMs + MARGIN_MS + repetition).coerceIn(least, MAX_PATIENCE_MS)
    }

    private companion object {
        const val CONTENT_TYPE_HANDSHAKE: Byte = 0x16
        const val BUFFER = 16 * 1024
        const val MAX_ADDRESSES = 4
        const val CONNECT_STAGGER_MS = 250L

        /** Connecting takes one round trip, and rarely more than a second. */
        const val OTHERWISE_MS = 1_500L
        const val LOOKUP_MS = 1_000L
        const val CONNECT_TIMEOUT_MS = 10_000
        const val ANSWER_TIMEOUT_MS = 10_000

        const val MARGIN_MS = 250L
        const val MIN_PATIENCE_MS = 500L

        /** On a network without a block, a slow answer is just that most of the time. */
        const val MIN_DIRECT_PATIENCE_MS = 1_000L
        const val MAX_PATIENCE_MS = 3_000L
        const val NANOS = 1_000_000L
    }
}
