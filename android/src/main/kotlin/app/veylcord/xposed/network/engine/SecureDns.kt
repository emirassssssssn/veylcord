package app.veylcord.xposed.network.engine

import java.io.IOException
import java.net.InetAddress
import java.net.UnknownHostException
import java.util.concurrent.CancellationException
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutionException
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicBoolean

/** A DNS-over-HTTPS (RFC 8484) server. It's reached by address, so it needs no lookup itself. */
internal class DnsServer(val name: String, val address: String, val port: Int = 443, val path: String = "/dns-query")

/** Addresses of Discord's servers from earlier, for a start without a lookup. */
internal interface AddressBook {
    fun load(): Map<String, List<String>>
    fun save(host: String, addresses: List<String>)

    object Empty : AddressBook {
        override fun load() = emptyMap<String, List<String>>()
        override fun save(host: String, addresses: List<String>) = Unit
    }
}

/**
 * Looks up addresses over HTTPS, so the network can neither read nor forge the answers.
 *
 * Servers are authenticated by the certificate for their address. The first lookup of a host has to wait for an answer.
 * After that, the last answer is used right away, and renewed in the background when it's outdated. An address that's
 * wrong by then does no harm, as nobody but the real server has a certificate for the host.
 */
internal class SecureDns(
    private val connector: TlsConnector,
    private val workers: Workers,
    private val servers: List<DnsServer> = DEFAULT_SERVERS,
    private val addressBook: AddressBook = AddressBook.Empty,
    private val now: () -> Long = System::currentTimeMillis,
) {
    private class Entry(val addresses: List<InetAddress>, val expiresAt: Long)
    private class Idle(val server: DnsServer, val connection: TlsConnection, val since: Long)

    private val cache = ConcurrentHashMap<String, Entry>()
    private val running = ConcurrentHashMap<String, CompletableFuture<Entry>>()

    // Guarded by itself.
    private val idle = ArrayDeque<Idle>()

    @Volatile
    private var unavailableUntil = 0L

    @Volatile
    private var failures = 0

    /** Counts the networks. What failed on an earlier one says nothing about this one. */
    @Volatile
    private var generation = 0

    /** The server that answered last. It's asked first from then on. */
    @Volatile
    var preferred: DnsServer? = null
        private set

    init {
        for ((host, addresses) in addressBook.load()) {
            cache[host] = Entry(addresses.map { InetAddress.getByAddress(host, InetAddress.getByName(it).address) }, 0)
        }
    }

    /**
     * @param fresh Whether to ask a server in any case, rather than to use an answer from earlier.
     * @param timeoutMs How long to wait. The lookup goes on after that, so there may be an answer the next time.
     * @throws IOException if no server could be reached, or [UnknownHostException] if the name has no address.
     */
    fun resolve(
        host: String,
        ipv6: Boolean,
        cancellation: Cancellation = Cancellation(),
        fresh: Boolean = false,
        timeoutMs: Long = MAX_WAIT_MS,
    ): List<InetAddress> {
        val name = host.lowercase()
        val entry = cache[name]
        if (!fresh && entry != null) {
            if (entry.expiresAt <= now()) ask(name, ipv6)
            return entry.addresses
        }
        return ask(name, ipv6).await(cancellation, timeoutMs).addresses
    }

    /** What a server answered at some point, or null if none did. Never waits. */
    fun remembered(host: String): List<InetAddress>? = cache[host.lowercase()]?.addresses

    /** Call when the network changed. Answers stay, as they didn't come from the network, but are looked up again. */
    fun reset() {
        generation++
        for ((name, entry) in cache) cache.replace(name, entry, Entry(entry.addresses, 0))
        // Those may hang. Whoever waits for them already goes on doing so, but nobody else has to.
        running.clear()
        unavailableUntil = 0
        failures = 0
        synchronized(idle) { idle.toList().also { idle.clear() } }.forEach { it.connection.close() }
    }

    /** Starts a lookup. If the same one already runs, that's enough for everyone. */
    private fun ask(name: String, ipv6: Boolean): CompletableFuture<Entry> {
        val lookup = CompletableFuture<Entry>()
        running.putIfAbsent(name, lookup)?.let { return it }

        // Everyone who asks from now on waits for this, so it has to end in any case.
        fun finish(answer: Result<Entry>) {
            running.remove(name, lookup)
            answer.fold(lookup::complete, lookup::completeExceptionally)
        }
        try {
            workers.submit { finish(runCatching { query(name, ipv6).also { remember(name, it) } }) }
        } catch (e: RejectedExecutionException) {
            finish(Result.failure(ConnectionException(Failure.CANCELLED, e)))
        } catch (e: OutOfMemoryError) {
            // That's also what the system throws when it has no threads left.
            finish(Result.failure(ConnectionException(Failure.LOOKUP, e)))
        }
        return lookup
    }

    private fun <T> CompletableFuture<T>.await(cancellation: Cancellation, timeoutMs: Long): T {
        // Others may wait for the same lookup, so only the waiting can be cancelled.
        val own = thenApply { it }
        val registration = cancellation.register(AutoCloseable { own.cancel(false) })
        try {
            return own.get(timeoutMs, TimeUnit.MILLISECONDS)
        } catch (e: TimeoutException) {
            throw ConnectionException(Failure.TIMEOUT, e)
        } catch (e: ExecutionException) {
            throw e.cause as? IOException ?: ConnectionException(Failure.PROTOCOL, e.cause)
        } catch (_: CancellationException) {
            throw ConnectionException(Failure.CANCELLED)
        } finally {
            cancellation.release(registration)
        }
    }

    private fun remember(name: String, entry: Entry) {
        if (cache.size >= MAX_ENTRIES) cache.clear()
        val previous = cache.put(name, entry)
        if (previous?.addresses?.toSet() != entry.addresses.toSet()) {
            addressBook.save(name, entry.addresses.map { it.hostAddress!! })
        }
    }

    private fun query(host: String, ipv6: Boolean): Entry {
        // Otherwise every lookup would wait for all servers to time out again.
        if (now() < unavailableUntil) throw ConnectionException(Failure.UNREACHABLE)

        val generation = generation
        val ordered = servers.sortedByDescending { it === preferred }
        val done = AtomicBoolean()
        val (server, answer) = try {
            workers.race(ordered, { STAGGER_MS }, Cancellation()) { server, attempt ->
                server to ask(server, host, ipv6, attempt) { done.compareAndSet(false, true) }
            }
        } catch (e: ConnectionException) {
            if (generation != this.generation) throw e
            unavailableUntil = now() + minOf(MIN_RETRY_MS shl minOf(failures++, 10), MAX_RETRY_MS)
            throw e
        }
        preferred = server
        failures = 0

        if (answer.addresses.isEmpty()) throw UnknownHostException(host)
        return Entry(answer.addresses, now() + answer.ttlSeconds.coerceIn(MIN_TTL_SECONDS, MAX_TTL_SECONDS) * 1000)
    }

    /** @param isFirst Whether nobody else was faster. Only called once there's an answer. */
    private fun ask(
        server: DnsServer,
        host: String,
        ipv6: Boolean,
        cancellation: Cancellation,
        isFirst: () -> Boolean,
    ): DnsAnswer {
        val reused = takeIdle(server, cancellation)
        if (reused != null) {
            try {
                return reused.ask(server, host, ipv6).also { keep(server, reused, isFirst()) }
            } catch (_: IOException) {
                // The server doesn't wait for more questions forever.
                reused.close()
                cancellation.check()
            }
        }

        val connection = open(server, cancellation)
        try {
            return connection.ask(server, host, ipv6).also { keep(server, connection, isFirst()) }
        } catch (e: IOException) {
            connection.close()
            throw e
        }
    }

    private fun open(server: DnsServer, cancellation: Cancellation): TlsConnection {
        val address = listOf(InetAddress.getByName(server.address))
        // Some networks also block these servers. There's no name to hide, but cutting the message can still help.
        return try {
            connector.open(server.address, address, server.port, Strategy.DIRECT, cancellation)
        } catch (e: ConnectionException) {
            if (e.failure != Failure.RESET && e.failure != Failure.TIMEOUT) throw e
            connector.open(server.address, address, server.port, Strategy.RECORD_SPLIT, cancellation)
        }
    }

    /** Asks for IPv4 addresses. Where those work, they are all that's needed, and where they don't, hosts have none. */
    private fun TlsConnection.ask(server: DnsServer, host: String, ipv6: Boolean): DnsAnswer {
        val answer = ask(server, host, DnsMessage.TYPE_A)
        return if (answer.addresses.isEmpty() && ipv6) ask(server, host, DnsMessage.TYPE_AAAA) else answer
    }

    private fun TlsConnection.ask(server: DnsServer, host: String, type: Int): DnsAnswer {
        val response = exchange(
            "POST",
            if (':' in server.address) "[${server.address}]" else server.address,
            server.path,
            mapOf("Accept" to MEDIA_TYPE, "Content-Type" to MEDIA_TYPE),
            DnsMessage.query(host, type),
        )
        if (response.status != 200) throw ConnectionException(Failure.PROTOCOL)
        return DnsMessage.answer(response.body, host, type)
    }

    // region Open connections, so that most lookups only take one round trip

    private fun takeIdle(server: DnsServer, cancellation: Cancellation): TlsConnection? {
        while (true) {
            val candidate = synchronized(idle) {
                idle.firstOrNull { it.server === server }?.also { idle.remove(it) }
            } ?: return null
            if (now() - candidate.since < MAX_IDLE_MS && candidate.connection.handOver(cancellation)) {
                return candidate.connection
            }
            candidate.connection.close()
        }
    }

    private fun keep(server: DnsServer, connection: TlsConnection, wanted: Boolean) {
        if (!wanted || !connection.handOver(Cancellation())) return connection.close()
        val surplus = synchronized(idle) {
            idle += Idle(server, connection, now())
            if (idle.size > MAX_IDLE) idle.removeFirst() else null
        }
        surplus?.connection?.close()
    }

    // endregion

    companion object {
        private const val MEDIA_TYPE = "application/dns-message"
        private const val STAGGER_MS = 250L
        private const val MIN_TTL_SECONDS = 60L
        private const val MAX_TTL_SECONDS = 3600L
        private const val MAX_WAIT_MS = 30_000L
        private const val MIN_RETRY_MS = 2_000L
        private const val MAX_RETRY_MS = 60_000L
        private const val MAX_ENTRIES = 256
        private const val MAX_IDLE = 3
        private const val MAX_IDLE_MS = 30_000L

        /** Public servers with a certificate for their address and support for HTTP/1.1. Quad9 dropped the latter. */
        val DEFAULT_SERVERS = listOf(
            DnsServer("Cloudflare", "1.1.1.1"),
            DnsServer("Google", "8.8.8.8"),
            DnsServer("AdGuard (unfiltered)", "94.140.14.140"),
            DnsServer("Cloudflare", "1.0.0.1"),
            DnsServer("Google", "8.8.4.4"),
            DnsServer("Cloudflare", "2606:4700:4700::1111"),
        )
    }
}
