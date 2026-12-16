package app.veylcord.xposed.network.engine

import java.io.IOException
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.ServerSocket
import java.net.Socket
import java.nio.ByteBuffer
import java.util.concurrent.CountDownLatch
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLEngine
import kotlin.concurrent.thread
import kotlin.test.*
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlin.time.measureTime

class RankingTest {
    private val ranking = Ranking(Strategy.entries)

    @Test
    fun `starts with the most different ones`() {
        assertEquals(Strategy.FALLBACKS, ranking.alternativesTo(Strategy.RECORD))
        assertEquals(emptyList(), ranking.best())
    }

    @Test
    fun `prefers what worked, and avoids what didn't`() {
        ranking.worked(Strategy.SPLIT_DISORDER)
        ranking.failed(Strategy.RECORD_SPLIT)
        assertEquals(
            listOf(Strategy.SPLIT_DISORDER, Strategy.RECORD_DISORDER, Strategy.RECORD_FAKE),
            ranking.alternativesTo(Strategy.RECORD),
        )
        assertEquals(listOf(Strategy.SPLIT_DISORDER), ranking.best())
        ranking.reset(listOf(Strategy.FAKE, Strategy.SPLIT))
        assertEquals(listOf(Strategy.FAKE, Strategy.SPLIT), ranking.best())
    }

    @Test
    fun `replaces a strategy only once it keeps failing`() {
        repeat(10) { ranking.worked(Strategy.RECORD) }
        ranking.worked(Strategy.FAKE)
        repeat(2) {
            ranking.failed(Strategy.RECORD)
            assertFalse(ranking.prefers(Strategy.FAKE, Strategy.RECORD))
        }
        ranking.failed(Strategy.RECORD)
        assertTrue(ranking.prefers(Strategy.FAKE, Strategy.RECORD))
        // Then it works again, and one connection gets lost.
        ranking.passed(Strategy.RECORD)
        ranking.failed(Strategy.RECORD)
        assertFalse(ranking.prefers(Strategy.FAKE, Strategy.RECORD))
    }
}

class WorkersTest {
    private class Resource : AutoCloseable {
        @Volatile
        var closed = false

        override fun close() {
            closed = true
        }
    }

    @Test
    fun `closes results that nobody needs anymore`() = Workers().use { workers ->
        val resources = List(4) { Resource() }
        // Once there's a result, no more attempts start.
        val started = CountDownLatch(resources.size)
        val first = workers.race(resources, { 0 }, Cancellation(), Resource::close) { resource, _ ->
            started.countDown()
            started.await()
            Thread.sleep(50L * resources.indexOf(resource))
            resource
        }
        repeat(200) { if (resources.count { it.closed } < 3) Thread.sleep(10) }
        assertEquals(listOf(false, true, true, true), resources.map { it.closed })
        assertSame(resources[0], first)
    }
}

class DistancesTest {
    private val workers = Workers()
    private val measured = AtomicInteger()

    @AfterTest
    fun cleanup() = workers.close()

    /** Servers are [distance] hops away. Connections that don't get there fail, or just never do anything. */
    private fun distances(distance: Int, silent: Boolean = false) = Distances(object : SocketTuning by SocketTuning.None {
        override fun limitHops(socket: Socket, hops: Int?, address: InetAddress) {
            measured.incrementAndGet()
            if (hops!! >= distance) return
            if (silent) while (!socket.isClosed) Thread.sleep(5)
            throw IOException("Expired")
        }
    }, workers)

    private fun server() = ServerSocket(0, 50, InetAddress.getLoopbackAddress()).also { server ->
        thread(isDaemon = true) { runCatching { while (true) server.accept().close() } }
    }

    @Test
    fun `finds the distance`() {
        server().use { server ->
            for (distance in listOf(1, 4, 5, 11, 28)) for (silent in listOf(false, true)) {
                val found: Int
                val duration = measureTime {
                    found = distances(distance, silent).to(InetAddress.getLoopbackAddress(), server.localPort)
                }
                assertEquals(distance, found, "silent: $silent")
                assertTrue(duration < 1.4.seconds, "$duration")
            }
        }
    }

    @Test
    fun `measures once for everyone`() {
        server().use { server ->
            val distances = distances(9)
            val found = java.util.Collections.synchronizedList(mutableListOf<Int>())
            List(20) { thread { found += distances.to(InetAddress.getLoopbackAddress(), server.localPort) } }
                .forEach { it.join() }
            // Nobody listens there, but it's the same network.
            found += distances.to(InetAddress.getByName("127.0.7.7"), server.localPort)
            assertEquals(List(21) { 9 }, found.toList())
            // Seven, then three, unless it already knew enough.
            assertTrue(measured.get() in 1..10, "${measured.get()}")
        }
    }

    @Test
    fun `assumes something when nothing gets through, and looks again the next time`() {
        server().use { server ->
            val distances = distances(100)
            for (count in 1..2) {
                assertEquals(6, distances.to(InetAddress.getLoopbackAddress(), server.localPort))
                assertEquals(7 * count, measured.get())
            }
        }
    }
}

class ServerHelloTest {
    private fun engine(client: Boolean): SSLEngine =
        SSLContext.getInstance("TLS").apply { init(null, null, null) }.createSSLEngine().apply { useClientMode = client }

    private fun hello(): ByteArray {
        val out = ByteBuffer.allocate(20_000)
        engine(client = true).wrap(ByteBuffer.allocate(0), out)
        return out.array().copyOf(out.position())
    }

    /** What a server for TLS 1.3 (or 1.2) answers, with the session ID from [hello] or its own. */
    private fun answer(hello: ByteArray, tls13: Boolean): ByteArray {
        val id = hello.copyOfRange(43, 44 + hello[43])
        val extensions = if (tls13) byteArrayOf(0, 51, 0, 1, 7, 0, 43, 0, 2, 3, 4) else byteArrayOf(0, 23, 0, 0)
        val body = byteArrayOf(3, 3) + ByteArray(32) { 9 } + id + byteArrayOf(0x13, 1, 0) +
            byteArrayOf(0, extensions.size.toByte()) + extensions
        val message = byteArrayOf(2, 0, 0, body.size.toByte()) + body
        return byteArrayOf(22, 3, 3, 0, message.size.toByte()) + message
    }

    @Test
    fun `tells an answer to the decoy from one to the app`() {
        val hello = hello()
        val decoy = assertNotNull(Decoy.clientHello(hello.size))
        assertFalse(ServerHello.isForSomeoneElse(answer(hello, tls13 = true), hello))
        assertTrue(ServerHello.isForSomeoneElse(answer(decoy, tls13 = true), hello))
        // There, servers choose the ID.
        assertFalse(ServerHello.isForSomeoneElse(answer(decoy, tls13 = false), hello))
    }

    @Test
    fun `accepts whatever it can't read`() {
        val hello = hello()
        val answer = answer(assertNotNull(Decoy.clientHello(hello.size)), tls13 = true)
        for (size in 0..answer.size - 6) assertFalse(ServerHello.isForSomeoneElse(answer.copyOf(size), hello), "$size")
        for (at in answer.indices) {
            ServerHello.isForSomeoneElse(answer.copyOf().also { it[at] = -1 }, hello)
            ServerHello.isForSomeoneElse(answer, hello.copyOf(at))
        }
        assertFalse(ServerHello.isForSomeoneElse(byteArrayOf(21, 3, 3, 0, 2, 2, 40), hello))
    }
}

/** Lookups over HTTPS, with a [FakeNetwork] in between. */
class SecureDnsTest {
    private val network = FakeNetwork()
    private val workers = Workers()
    private var time = 0L
    private val saved = mutableMapOf<String, List<String>>()

    private val addressBook = object : AddressBook {
        override fun load() = saved.toMap()
        override fun save(host: String, addresses: List<String>) {
            saved[host] = addresses
        }
    }

    private fun dns() = SecureDns(
        TlsConnector(Desync(SocketTuning.None) { _, _ -> 8 }, { network.clientSockets }, readTimeoutMs = 1_000),
        workers,
        listOf(DnsServer("Fake", DNS_SERVER, network.port)),
        addressBook,
        now = { time },
    )

    private fun lookups(count: Int) {
        repeat(200) { if (network.secureLookups.get() < count) Thread.sleep(10) }
        Thread.sleep(50)
        assertEquals(count, network.secureLookups.get())
    }

    @AfterTest
    fun cleanup() {
        workers.close()
        network.close()
    }

    @Test
    fun `asks several questions over one connection`() {
        val dns = dns()
        for (host in listOf(API_HOST, GATEWAY_HOST, CDN_HOST)) dns.resolve(host, ipv6 = false)
        lookups(3)
        assertEquals(1, network.connections.get())
        time += 60_000
        dns.resolve(API_HOST, ipv6 = false, fresh = true)
        assertEquals(2, network.connections.get())
    }

    @Test
    fun `connects again when the server closed the connection`() {
        val dns = dns()
        dns.resolve(API_HOST, ipv6 = false)
        network.disconnect()
        assertEquals(listOf("127.0.0.1"), dns.resolve(CDN_HOST, ipv6 = false).map { it.hostAddress })
    }

    @Test
    fun `asks once for everyone who wants to know the same`() {
        network.latencyMs = 50
        val dns = dns()
        List(20) { thread { dns.resolve(API_HOST, ipv6 = false) } }.forEach { it.join() }
        lookups(1)
    }

    @Test
    fun `uses old answers while it gets a new one`() {
        dns().resolve(API_HOST, ipv6 = false)
        assertEquals(mapOf(API_HOST to listOf("127.0.0.1")), saved.toMap())

        network.latencyMs = 100
        val dns = dns()
        val duration = measureTime { assertEquals(1, dns.resolve(API_HOST, ipv6 = false).size) }
        assertTrue(duration < 100.milliseconds, "$duration")
        lookups(2)
        dns.resolve(API_HOST, ipv6 = false)
        lookups(2)
        time += 3_600_000
        network.secureDnsDown = true
        assertEquals(1, dns.resolve(API_HOST, ipv6 = false).size)
    }

    @Test
    fun `doesn't ask a server over and over that doesn't answer`() {
        network.secureDnsDown = true
        val dns = dns()
        assertFailsWith<IOException> { dns.resolve(API_HOST, ipv6 = false) }
        val asked = network.secureLookups.get()
        repeat(10) { assertFailsWith<IOException> { dns.resolve(API_HOST, ipv6 = false) } }
        assertEquals(asked, network.secureLookups.get())

        network.secureDnsDown = false
        time += 2_000
        assertEquals(1, dns.resolve(API_HOST, ipv6 = false).size)
    }

    @Test
    fun `starts over on another network`() {
        network.secureDnsSilent = true
        val dns = dns()
        val waiting = thread { runCatching { dns.resolve(API_HOST, ipv6 = false) } }
        lookups(1)
        network.secureDnsSilent = false
        dns.reset()
        val duration = measureTime { assertEquals(1, dns.resolve(API_HOST, ipv6 = false).size) }
        assertTrue(duration < 500.milliseconds, "$duration")
        waiting.join()
        // That the old one failed doesn't count.
        assertEquals(1, dns.resolve(CDN_HOST, ipv6 = false).size)
    }

    @Test
    fun `only waits as long as it may`() {
        network.latencyMs = 100
        val dns = dns()
        val duration = measureTime { assertFailsWith<IOException> { dns.resolve(API_HOST, ipv6 = false, timeoutMs = 50) } }
        assertTrue(duration < 300.milliseconds, "$duration")
        lookups(1)
        assertEquals(1, dns.resolve(API_HOST, ipv6 = false, timeoutMs = 2_000).size)
        lookups(1)
    }

    @Test
    fun `fails rather than hangs when it can't start`() {
        val dns = dns()
        workers.close()
        repeat(2) { assertFailsWith<IOException> { dns.resolve(API_HOST, ipv6 = false) } }
    }

    @Test
    fun `stops waiting when cancelled, without spoiling it for others`() {
        network.latencyMs = 100
        val dns = dns()
        val cancellation = Cancellation()
        val failure = arrayOfNulls<Throwable>(1)
        val waiting = thread { failure[0] = runCatching { dns.resolve(API_HOST, false, cancellation) }.exceptionOrNull() }
        Thread.sleep(50)
        val duration = measureTime {
            cancellation.cancel()
            waiting.join()
        }
        assertTrue(duration < 200.milliseconds, "$duration")
        assertEquals(Failure.CANCELLED, assertIs<ConnectionException>(failure[0]).failure)
        assertEquals(1, dns.resolve(API_HOST, ipv6 = false).size)
        lookups(1)
    }
}

/** Single connections through the proxy, to servers that behave in all kinds of ways. */
internal class DialerTest : EngineTest() {
    /** Handles each connection with the next of [handlers], and the rest with the last one. */
    private fun server(vararg handlers: (Socket) -> Unit): ServerSocket {
        val server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1")).also { closeables += it }
        val count = AtomicInteger()
        thread(isDaemon = true) {
            while (!server.isClosed) {
                val socket = runCatching { server.accept() }.getOrNull() ?: continue
                val handler = handlers[minOf(count.getAndIncrement(), handlers.lastIndex)]
                thread(isDaemon = true) { runCatching { socket.use(handler) } }
            }
        }
        return server
    }

    private fun connect(server: ServerSocket): Socket {
        // Nothing is blocked here, so there's no need to be quick about giving up.
        val engine = engine(Consent.GRANTED, timeoutMs = 15_000)
        engine.start()
        engine.await(EngineStatus.DISABLED)
        val address = InetSocketAddress(LocalProxy.HOST, assertNotNull(engine.proxy().port))
        return Socket(Proxy(Proxy.Type.HTTP, address)).apply {
            soTimeout = 15_000
            connect(InetSocketAddress("127.0.0.1", server.localPort))
        }
    }

    private val hello = Decoy.clientHello(300)!!
    private val alert = byteArrayOf(21, 3, 3, 0, 2, 2, 40)

    private fun Socket.readHello() = getInputStream().readExactly(5).let { header ->
        header + getInputStream().readExactly((header[3].toInt() and 0xff shl 8) or (header[4].toInt() and 0xff))
    }

    @Test
    fun `sends what comes after the ClientHello only once`() {
        val rest = "early data".toByteArray()
        val received = java.util.Collections.synchronizedList(mutableListOf<String>())
        val server = server(
            { it.getInputStream().readBytes() },
            {
                while (it.getInputStream().available() < 300) Thread.sleep(5)
                it.getOutputStream().write(byteArrayOf(22, 3, 3, 0, 1, 2))
                received += it.getInputStream().readBytes().decodeToString().takeLast(rest.size)
            },
        )
        connect(server).use {
            it.getOutputStream().write(hello + rest)
            assertEquals(22, it.getInputStream().read())
            it.shutdownOutput()
            it.getInputStream().readBytes()
        }
        repeat(100) { if (received.isEmpty()) Thread.sleep(10) }
        assertEquals(listOf("early data"), received.toList())
    }

    @Test
    fun `prefers an answer over a refusal, and shows the refusal if there's nothing else`() {
        val refuse = { socket: Socket ->
            socket.readHello()
            socket.getOutputStream().write(alert)
            socket.getInputStream().read()
            Unit
        }
        val accept = { socket: Socket ->
            socket.readHello()
            socket.getOutputStream().write(byteArrayOf(22, 1, 2))
            socket.getInputStream().read()
            Unit
        }
        for ((server, expected) in listOf(server(refuse, refuse, accept) to 22, server(refuse) to 21)) {
            connect(server).use {
                it.getOutputStream().write(hello)
                assertEquals(expected, it.getInputStream().read())
            }
        }
    }

    @Test
    fun `doesn't give up on a slow server`() {
        val server = server({
            it.readHello()
            Thread.sleep(5_000)
            it.getOutputStream().write(22)
            it.getInputStream().read()
        })
        connect(server).use {
            it.getOutputStream().write(hello)
            assertEquals(22, it.getInputStream().read())
        }
    }
}
