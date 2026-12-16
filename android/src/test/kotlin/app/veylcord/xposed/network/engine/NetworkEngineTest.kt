package app.veylcord.xposed.network.engine

import java.io.IOException
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.ServerSocket
import java.net.Socket
import java.nio.file.Files
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.concurrent.thread
import kotlin.test.*
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeSource
import okio.FileSystem
import okio.Path.Companion.toOkioPath

/** The whole engine, with real connections through a [FakeNetwork]. */
internal class NetworkEngineTest : EngineTest() {
    @Test
    fun `leaves an open network alone`() {
        val engine = engine()
        engine.start()
        engine.await(EngineStatus.DISABLED)

        assertEquals(Plan.PASSTHROUGH, engine.plan)
        assertEquals(listOf(EngineStatus.INITIALIZING, EngineStatus.DISABLED), network.statuses)
        assertEquals(0, network.secureLookups.get())
        val report = engine.report()
        assertTrue(listOf(report.lookup, report.api, report.gateway, report.cdn).all { it?.ok == true })
        assertNotNull(report.initDurationMs)
        assertEquals('H'.code, engine.connectLikeApp())
        assertEquals(0, engine.report().adjustedConnections)
    }

    @Test
    fun `asks before it does anything on a blocked network`() {
        network.filtering = Filtering.RESET_BY_RECORD
        val engine = engine()
        engine.start()
        engine.await(EngineStatus.PERMISSION_REQUIRED)

        assertEquals(Plan.PASSTHROUGH, engine.plan)
        assertEquals(0, network.secureLookups.get())
        assertEquals(false, engine.report().api?.ok)
        assertFailsWith<IOException> { engine.connectLikeApp() }

        engine.answerConsent(true)
        engine.await(EngineStatus.ACTIVE)
        assertTrue(engine.plan.engaged)
        assertEquals('H'.code, engine.connectLikeApp())
        val report = engine.report()
        assertTrue(listOf(report.lookup, report.api, report.gateway, report.cdn).all { it?.ok == true })
        assertEquals(1, report.adjustedConnections)
        assertNotNull(report.lastSuccessAt)
    }

    @Test
    fun `stays off when the user says no, also after a restart`() {
        network.filtering = Filtering.RESET_BY_RECORD
        engine().run {
            start()
            await(EngineStatus.PERMISSION_REQUIRED)
            answerConsent(false)
            await(EngineStatus.DISABLED)
        }
        network.statuses.clear()
        network.blockedConnections.set(0)

        val restarted = engine()
        restarted.start()
        restarted.await(EngineStatus.DISABLED)
        assertEquals(listOf(EngineStatus.DISABLED), network.statuses)
        assertEquals(0, network.blockedConnections.get())
    }

    @Test
    fun `gets through a network that swallows connections`() {
        network.filtering = Filtering.DROP_BY_RECORD
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.ACTIVE)
        assertEquals('H'.code, engine.connectLikeApp())
    }

    @Test
    fun `only uses secure lookups when only lookups are blocked`() {
        network.poisonedDns = true
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.ACTIVE)
        assertEquals(Plan(Strategy.DIRECT, secureDns = true), engine.plan)
        assertEquals("Fake", engine.report().dnsServer)
        assertEquals('H'.code, engine.connectLikeApp())
        // Names that don't exist are left to the system.
        assertNull(engine.lookup("unknown.test"))
    }

    @Test
    fun `gets around blocked lookups and connections at once`() {
        network.poisonedDns = true
        network.filtering = Filtering.RESET_BY_RECORD
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.ACTIVE)
        assertTrue(engine.plan.secureDns)
        assertNotEquals(Strategy.DIRECT, engine.plan.strategy)
        assertEquals('H'.code, engine.connectLikeApp())
    }

    @Test
    fun `respects that secure lookups are turned off`() {
        network.poisonedDns = true
        val engine = engine(Consent.GRANTED, secureDns = false)
        engine.start()
        engine.await(EngineStatus.UNSUPPORTED_NETWORK)
        assertEquals(0, network.secureLookups.get())

        engine.setSecureDns(true)
        engine.await(EngineStatus.ACTIVE)
    }

    @Test
    fun `admits when nothing works`() {
        network.filtering = Filtering.RESET_BY_HANDSHAKE
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.UNSUPPORTED_NETWORK)
        assertEquals(Plan.PASSTHROUGH, engine.plan)
        assertEquals(false, engine.report().api?.ok)
        assertFailsWith<IOException> { engine.connectLikeApp() }
    }

    @Test
    fun `tells missing internet apart from a block`() {
        network.state = NetworkState.OFFLINE
        val engine = engine()
        engine.start()
        engine.await(EngineStatus.CONNECTION_FAILED)

        network.state = NetworkState("home", "Wi-Fi", online = true, validated = false, captivePortal = true)
        engine.onNetworkChanged()
        Thread.sleep(1_000)
        assertEquals(EngineStatus.CONNECTION_FAILED, engine.report().status)

        network.state = NetworkState("home", "Wi-Fi", online = true, validated = true)
        engine.onNetworkChanged()
        engine.await(EngineStatus.DISABLED)
        assertFalse(EngineStatus.PERMISSION_REQUIRED in network.statuses)
    }

    @Test
    fun `follows the device from one network to another`() {
        network.filtering = Filtering.RESET_BY_RECORD
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.ACTIVE)

        network.filtering = Filtering.NONE
        network.state = NetworkState("carrier", "Mobile data", online = true, validated = true)
        engine.onNetworkChanged()
        engine.await(EngineStatus.DISABLED)
        assertEquals(Plan.PASSTHROUGH, engine.plan)

        // The first network is known now, so there's no need to wait for checks.
        network.filtering = Filtering.RESET_BY_RECORD
        network.state = NetworkState("home", "Wi-Fi", online = true, validated = true)
        engine.setForeground(false)
        engine.onNetworkChanged()
        assertTrue(engine.plan.engaged)
        assertEquals(EngineStatus.DISABLED, engine.report().status)
        engine.setForeground(true)
        engine.await(EngineStatus.ACTIVE)
    }

    @Test
    fun `applies what worked before without a wait`() {
        network.filtering = Filtering.RESET_BY_RECORD
        engine(Consent.GRANTED).run {
            start()
            await(EngineStatus.ACTIVE)
            stop()
        }
        network.blockedConnections.set(0)

        val restarted = engine()
        restarted.start()
        assertEquals('H'.code, restarted.connectLikeApp())
        restarted.await(EngineStatus.ACTIVE)
        assertEquals(0, network.blockedConnections.get())
    }

    @Test
    fun `finds another way when what worked before stops working`() {
        network.filtering = Filtering.RESET_BY_RECORD
        val store = store()
        store.updateSettings { NetworkSettings(Consent.GRANTED) }
        // Cutting only segments doesn't get through this filter.
        store.saveProfile("home", NetworkProfile(Strategy.SPLIT.id, secureDns = false, System.currentTimeMillis()))

        val engine = engine()
        engine.start()
        engine.await(EngineStatus.ACTIVE)
        assertTrue(engine.plan.strategy.recordCuts.isNotEmpty())
    }

    @Test
    fun `turns itself off when the block is lifted`() {
        val store = store()
        store.updateSettings { NetworkSettings(Consent.GRANTED) }
        store.saveProfile("home", NetworkProfile(Strategy.RECORD.id, secureDns = false, directCheckedAt = 0))

        val engine = engine()
        engine.start()
        engine.await(EngineStatus.DISABLED)
        assertEquals(Plan.PASSTHROUGH, engine.plan)
    }

    @Test
    fun `notices a block that starts later`() {
        val engine = engine()
        engine.start()
        engine.await(EngineStatus.DISABLED)

        network.filtering = Filtering.RESET_BY_RECORD
        repeat(2) { assertFailsWith<IOException> { engine.connectLikeApp() } }
        assertEquals(EngineStatus.DISABLED, engine.report().status)
        assertFailsWith<IOException> { engine.connectLikeApp() }
        engine.await(EngineStatus.PERMISSION_REQUIRED)
        assertEquals(3, engine.report().failedConnections)
    }

    @Test
    fun `holds connections back until there is a result, but not for long`() {
        network.lost.set(1_000)
        val engine = engine(Consent.GRANTED, timeoutMs = 60_000)
        // Not started: nothing to wait for.
        engine.awaitReady()

        engine.start()
        val start = TimeSource.Monotonic.markNow()
        engine.awaitReady()
        assertTrue(start.elapsedNow() in 4.seconds..7.seconds, "${start.elapsedNow()}")
    }

    @Test
    fun `starts once, and leaves nothing behind`() {
        network.filtering = Filtering.RESET_BY_RECORD
        val engine = engine(Consent.GRANTED)
        List(8) { thread { engine.start() } }.forEach { it.join() }
        engine.await(EngineStatus.ACTIVE)
        assertEquals(1, logs.count { it.startsWith("Checking the network") })

        engine.stop()
        assertEquals(Plan.PASSTHROUGH, engine.plan)
        assertEquals(EngineStatus.DISABLED, engine.report().status)
        engine.start()
        engine.recheck()
        Thread.sleep(300)
        assertEquals(1, logs.count { it.startsWith("Checking the network") })
        assertTrue(Thread.getAllStackTraces().keys.none { it.name.startsWith("veylcord-net") && it.isAlive })
    }

    @Test
    fun `a new request replaces a running check`() {
        network.filtering = Filtering.DROP_BY_RECORD
        val engine = engine(Consent.GRANTED)
        engine.start()
        Thread.sleep(300)
        repeat(5) { engine.recheck() }
        engine.await(EngineStatus.ACTIVE)
        assertEquals(1, network.statuses.count { it == EngineStatus.ACTIVE })
    }

    @Test
    fun `the proxy passes connections on as they are where nothing is blocked`() {
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.DISABLED)
        val proxy = engine.proxy()
        repeat(3) { assertEquals('H'.code, proxy.request()) }
        val report = engine.report()
        assertEquals(listOf(3, 3, 0, 0, 0), report.run {
            listOf(connections, proxiedConnections, adjustedConnections, retriedConnections, failedConnections)
        })
    }

    @Test
    fun `the proxy holds connections back until it knows how to make them`() {
        network.filtering = Filtering.DROP_BY_RECORD
        network.poisonedDns = true
        val engine = engine(Consent.GRANTED)
        val proxy = engine.proxy()
        engine.start()
        assertEquals('H'.code, proxy.request())
        assertEquals('H'.code, proxy.request(CDN_HOST))
        assertEquals(EngineStatus.ACTIVE, engine.report().status)
        assertEquals(2, engine.report().adjustedConnections)
        assertEquals(0, engine.report().failedConnections)
    }

    @Test
    fun `the proxy tries another way when a connection gets no answer`() {
        for (filtering in listOf(Filtering.RESET_BY_RECORD, Filtering.DROP_BY_RECORD)) {
            network.filtering = Filtering.NONE
            network.state = network.state.copy(id = "$filtering")
            val engine = engine(Consent.GRANTED)
            engine.start()
            engine.await(EngineStatus.DISABLED)
            val proxy = engine.proxy()

            network.filtering = filtering
            network.blockedConnections.set(0)
            assertEquals('H'.code, proxy.request())
            assertEquals(1, network.blockedConnections.get())
            // It remembers what worked.
            assertEquals('H'.code, proxy.request())
            assertEquals(1, network.blockedConnections.get())
            assertEquals(1, engine.report().retriedConnections)
            assertEquals(0, engine.report().failedConnections)
            assertEquals(EngineStatus.DISABLED, engine.report().status)
        }
    }

    @Test
    fun `the proxy only tries other ways if the user agreed`() {
        val engine = engine()
        engine.start()
        engine.await(EngineStatus.DISABLED)
        val proxy = engine.proxy()
        network.filtering = Filtering.RESET_BY_RECORD
        assertFailsWith<IOException> { proxy.request() }
        assertEquals(0, engine.report().retriedConnections)
        assertEquals(1, engine.report().failedConnections)
    }

    @Test
    fun `the proxy gives up like a broken connection when nothing works`() {
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.DISABLED)
        val proxy = engine.proxy()
        network.filtering = Filtering.RESET_BY_HANDSHAKE
        assertFailsWith<IOException> { proxy.request() }
        assertEquals(engine.strategiesFor(API_HOST).size, network.blockedConnections.get())
        assertEquals(1, engine.report().failedConnections)
        // Not even a connection.
        assertFailsWith<IOException> { proxy.request("unknown.test") }
    }

    @Test
    fun `an exception becomes the rule when the rule keeps failing`() {
        network.filtering = Filtering.RESET_BY_RECORD
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.ACTIVE)
        assertEquals(Strategy.RECORD, engine.plan.strategy)

        fun helped(host: String) = engine.onAnswer(host, Strategy.RECORD_SPLIT, setOf(Strategy.RECORD))
        // Slower isn't worse.
        repeat(5) { engine.onAnswer("a.test", Strategy.RECORD_SPLIT) }
        assertEquals(Strategy.RECORD, engine.strategiesFor("a.test").first())

        repeat(3) { helped("a.test") }
        assertEquals(Strategy.RECORD, engine.plan.strategy)
        assertEquals(Strategy.RECORD_SPLIT, engine.strategiesFor("a.test").first())
        assertEquals(Strategy.RECORD, engine.strategiesFor("b.test").first())
        helped("b.test")
        assertEquals(Strategy.RECORD_SPLIT, engine.plan.strategy)
        assertEquals(Strategy.RECORD_SPLIT.id, store().profile("home")?.strategy)
        assertEquals(2, engine.report().retriedConnections)
        assertTrue(logs.none { ".test" in it }, "$logs")
    }

    @Test
    fun `the proxy is only for the app itself, and only for tunnels`() {
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.DISABLED)

        fun LocalProxy.say(request: String) = Socket(LocalProxy.HOST, port!!).use {
            it.soTimeout = 5_000
            it.getOutputStream().write(request.toByteArray())
            runCatching { it.getInputStream().readBytes().decodeToString() }.getOrDefault("")
        }
        val seen = CopyOnWriteArrayList<Pair<Int, Int>>()
        // The first one is the proxy's own check.
        val strict = engine.proxy { port, proxyPort -> seen += port to proxyPort; seen.size == 1 }
        assertEquals("", strict.say("CONNECT $API_HOST:${network.port} HTTP/1.1\r\n\r\n"))
        assertEquals(listOf(strict.port, strict.port), seen.map { it.second })
        assertNotEquals(seen[0].first, seen[1].first)
        assertFailsWith<IOException> { engine.proxy { _, _ -> false } }

        val proxy = engine.proxy()
        for (request in listOf("GET http://$API_HOST/ HTTP/1.1", "CONNECT $API_HOST HTTP/1.1", "CONNECT :1 HTTP/1.1", "x")) {
            assertEquals("HTTP/1.1 400 Bad Request\r\n\r\n", proxy.say("$request\r\nHost: $API_HOST\r\n\r\n"), request)
        }
        val port = assertNotNull(proxy.port)
        proxy.close()
        assertNull(proxy.port)
        assertFailsWith<IOException> { Socket(LocalProxy.HOST, port).close() }
    }

    @Test
    fun `the proxy passes on big transfers in both directions, and other protocols`() {
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.DISABLED)
        val proxy = engine.proxy()
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { echo ->
            thread(isDaemon = true) { echo.accept().use { it.getInputStream().copyTo(it.getOutputStream()) } }
            val address = InetSocketAddress(LocalProxy.HOST, assertNotNull(proxy.port))
            Socket(Proxy(Proxy.Type.HTTP, address)).use { socket ->
                socket.connect(InetSocketAddress("127.0.0.1", echo.localPort))
                val data = ByteArray(8 * 1024 * 1024) { (it * 31).toByte() }
                thread(isDaemon = true) {
                    socket.getOutputStream().write(data)
                    socket.shutdownOutput()
                }
                assertContentEquals(data, socket.getInputStream().readBytes())
            }
        }
        assertEquals(0, engine.report().connections)
    }

    @Test
    fun `does not start with the direct way after it failed`() {
        // Like a filter that blocks everything for a while once it has seen a name.
        network.filtering = Filtering.RESET_BY_HANDSHAKE
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.UNSUPPORTED_NETWORK)
        network.filtering = Filtering.RESET_BY_RECORD
        network.blockedConnections.set(0)
        engine.tryAgain(discreet = true)
        engine.await(EngineStatus.ACTIVE)
        assertEquals(Strategy.RECORD_URGENT, engine.plan.strategy)
        assertEquals(0, network.blockedConnections.get())
    }

    @Test
    fun `corrects answers that can't be right`() {
        network.filtering = Filtering.RESET_BY_RECORD
        val engine = engine(Consent.GRANTED)
        val fake = InetAddress.getByName("10.10.34.35")
        val real = InetAddress.getByName("192.0.2.1")
        assertNull(engine.correctLookup(API_HOST, listOf(fake)))

        engine.start()
        engine.await(EngineStatus.ACTIVE)
        assertFalse(engine.plan.secureDns)
        assertNull(engine.correctLookup(API_HOST, listOf(real)))
        assertEquals(listOf("127.0.0.1"), engine.correctLookup(API_HOST, listOf(fake))?.map { it.hostAddress })
        assertEquals(listOf("127.0.0.1"), engine.correctLookup(API_HOST, null)?.map { it.hostAddress })
    }

    @Test
    fun `the log and the report reveal nothing about the app's traffic`() {
        network.filtering = Filtering.RESET_BY_RECORD
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.ACTIVE)
        engine.connectLikeApp()
        val text = engine.report().toText()
        for (secret in listOf(API_HOST, GATEWAY_HOST, CDN_HOST, "127.0.0.1")) assertFalse(secret in text, text)
        assertTrue("Gateway WebSocket: OK" in text, text)
    }
}

class EngineLogTest {
    @Test
    fun `hides addresses, links, and keys`() {
        val token = "x".repeat(26) + "." + "y".repeat(6) + "." + "z".repeat(38)
        val message = "to 162.159.128.233 and 2606:4700:4700::1111, https://discord.com/api?key=1 with $token at 12:30:15"
        assertEquals(
            "to <address> and <address>, <url> with <redacted> at 12:30:15",
            EngineLog.redact(message),
        )
    }

    @Test
    fun `keeps only the latest entries`() {
        val log = EngineLog()
        repeat(250) { log.info("$it") }
        assertEquals(200, log.snapshot().size)
        assertEquals("249", log.snapshot().last().message)
    }
}

class NetworkStoreTest {
    private val directory = Files.createTempDirectory("veylcord-store").toFile()
    private val errors = mutableListOf<Throwable>()

    @AfterTest
    fun cleanup() {
        directory.deleteRecursively()
    }

    private fun store() = directory.toOkioPath().let {
        NetworkStore(
            FileSystem.SYSTEM, it / "network.json", it / "profiles.json", it / "addresses.json", onError = errors::add,
        )
    }

    @Test
    fun `remembers settings and the latest networks`() {
        val profile = NetworkProfile("record", secureDns = true, directCheckedAt = 1)
        store().run {
            updateSettings { it.copy(consent = Consent.GRANTED) }
            for (i in 1..20) saveProfile("$i", profile)
        }
        store().run {
            assertEquals(NetworkSettings(Consent.GRANTED), settings)
            assertNull(profile("1"))
            assertEquals(profile, profile("20"))
        }
        assertTrue(errors.isEmpty())
    }

    @Test
    fun `starts over when the files are broken`() {
        directory.resolve("network.json").writeText("{\"consent\":")
        directory.resolve("profiles.json").writeText("[]")
        assertEquals(NetworkSettings(), store().settings)
        assertEquals(2, errors.size)
    }
}
