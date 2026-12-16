package app.veylcord.xposed.network.engine

import java.io.IOException
import java.net.InetAddress
import java.net.UnknownHostException
import java.util.concurrent.ConcurrentHashMap

/** A DNS-over-HTTPS (RFC 8484) server. It's reached by address, so it needs no lookup itself. */
internal class DnsServer(val name: String, val address: String, val port: Int = 443, val path: String = "/dns-query")

/**
 * Looks up addresses over HTTPS, so the network can neither read nor forge the answers.
 *
 * Servers are authenticated by the certificate for their address. Answers are kept for as long as they allow.
 */
internal class SecureDns(
    private val connector: TlsConnector,
    private val workers: Workers,
    private val servers: List<DnsServer> = DEFAULT_SERVERS,
    private val now: () -> Long = System::currentTimeMillis,
) {
    private class Entry(val addresses: List<InetAddress>, val expiresAt: Long)

    private val cache = ConcurrentHashMap<String, Entry>()
    private val locks = ConcurrentHashMap<String, Any>()

    @Volatile
    private var unavailableUntil = 0L

    /** The server that answered last. It's asked first from then on. */
    @Volatile
    var preferred: DnsServer? = null
        private set

    /** @throws IOException if no server could be reached, or [UnknownHostException] if the name has no address. */
    fun resolve(host: String, ipv6: Boolean, cancellation: Cancellation = Cancellation()): List<InetAddress> {
        val name = host.lowercase()
        cached(name)?.let { return it }

        // The app opens several connections to the same host at once. One lookup is enough for all of them.
        try {
            synchronized(locks.getOrPut(name) { Any() }) {
                cached(name)?.let { return it }
                val entry = try {
                    query(name, ipv6, cancellation)
                } catch (e: UnknownHostException) {
                    throw e
                } catch (e: IOException) {
                    // An outdated address is better than none.
                    cache[name]?.takeIf { now() - it.expiresAt < MAX_STALE_MS } ?: throw e
                }
                if (cache.size >= MAX_ENTRIES) cache.clear()
                cache[name] = entry
                return entry.addresses
            }
        } finally {
            locks.remove(name)
        }
    }

    /** Forgets everything learned on the previous network. */
    fun reset() {
        cache.clear()
        unavailableUntil = 0
    }

    private fun cached(name: String) = cache[name]?.takeIf { it.expiresAt > now() }?.addresses

    private fun query(host: String, ipv6: Boolean, cancellation: Cancellation): Entry {
        // Otherwise every lookup would wait for all servers to time out again.
        if (now() < unavailableUntil) throw ConnectionException(Failure.UNREACHABLE)

        val ordered = servers.sortedByDescending { it === preferred }
        val (server, answers) = try {
            workers.race(ordered, STAGGER_MS, cancellation) { server, attempt ->
                server to ask(server, host, ipv6, attempt)
            }
        } catch (e: ConnectionException) {
            if (e.failure != Failure.CANCELLED) unavailableUntil = now() + RETRY_AFTER_MS
            throw e
        }
        preferred = server

        val addresses = answers.flatMap { it.addresses }
        if (addresses.isEmpty()) throw UnknownHostException(host)
        val ttl = answers.filter { it.addresses.isNotEmpty() }.minOf { it.ttlSeconds }
        return Entry(addresses, now() + ttl.coerceIn(MIN_TTL_SECONDS, MAX_TTL_SECONDS) * 1000)
    }

    private fun ask(server: DnsServer, host: String, ipv6: Boolean, cancellation: Cancellation): List<DnsAnswer> {
        val address = InetAddress.getByName(server.address)
        // Some networks also block these servers. There's no name to hide, but cutting the message can still help.
        val connection = try {
            connector.open(server.address, listOf(address), server.port, Strategy.DIRECT, cancellation)
        } catch (e: ConnectionException) {
            if (e.failure != Failure.RESET && e.failure != Failure.TIMEOUT) throw e
            connector.open(server.address, listOf(address), server.port, Strategy.RECORD_SPLIT, cancellation)
        }

        connection.use {
            val types = if (ipv6) listOf(DnsMessage.TYPE_A, DnsMessage.TYPE_AAAA) else listOf(DnsMessage.TYPE_A)
            return types.map { type ->
                val authority = if (':' in server.address) "[${server.address}]" else server.address
                val response = connection.exchange(
                    "POST",
                    authority,
                    server.path,
                    mapOf("Accept" to MEDIA_TYPE, "Content-Type" to MEDIA_TYPE),
                    DnsMessage.query(host, type),
                )
                if (response.status != 200) throw ConnectionException(Failure.PROTOCOL)
                DnsMessage.answer(response.body, host, type)
            }
        }
    }

    companion object {
        private const val MEDIA_TYPE = "application/dns-message"
        private const val STAGGER_MS = 400L
        private const val MIN_TTL_SECONDS = 60L
        private const val MAX_TTL_SECONDS = 3600L
        private const val MAX_STALE_MS = 24 * 60 * 60 * 1000L
        private const val RETRY_AFTER_MS = 30_000L
        private const val MAX_ENTRIES = 256

        /** Public servers with a certificate for their address and support for HTTP/1.1. Quad9 dropped the latter. */
        val DEFAULT_SERVERS = listOf(
            DnsServer("Cloudflare", "1.1.1.1"),
            DnsServer("Google", "8.8.8.8"),
            DnsServer("AdGuard (unfiltered)", "94.140.14.140"),
            DnsServer("Cloudflare", "2606:4700:4700::1111"),
        )
    }
}
