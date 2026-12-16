package app.veylcord.xposed.network.engine

import kotlin.concurrent.thread
import kotlin.test.*
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeSource
import kotlin.time.measureTime

/**
 * How fast the engine gets the app connected, and how it copes with trouble, on a network like those that block Discord in
 * Turkey: lookups lead to a server that never answers, and a server name in one piece gets the connection reset.
 */
internal class ReliabilityTest : EngineTest() {
    private val mobile = NetworkState("carrier", "Mobile data", online = true, validated = true)

    private fun block() = with(network) {
        latencyMs = 30
        poisonedDns = true
        silentBlockPage = true
        filtering = Filtering.RESET_BY_RECORD
    }

    /** Runs an engine until it has found out what works here. */
    private fun learn() = engine(Consent.GRANTED).run {
        start()
        await(EngineStatus.ACTIVE)
        stop()
    }

    @Test
    fun `connects quickly on the very first start`() {
        block()
        val engine = engine(Consent.GRANTED)
        val proxy = engine.proxy()
        engine.start()
        val duration = measureTime { assertEquals('H'.code, proxy.request()) }
        assertTrue(duration < 3.seconds, "$duration\n$logs")
        assertEquals(0, engine.report().failedConnections)
        assertNotNull(engine.report().firstConnectionMs)
    }

    @Test
    fun `connects right away after that, on new networks too`() {
        block()
        learn()
        for (state in listOf(network.state, mobile, mobile.copy(id = "another"))) {
            network.state = state
            network.blockedConnections.set(0)
            val engine = engine()
            val proxy = engine.proxy()
            engine.start()
            for (host in listOf(API_HOST, GATEWAY_HOST, CDN_HOST)) {
                val duration = measureTime { assertEquals('H'.code, proxy.request(host)) }
                assertTrue(duration < 1.seconds, "$duration\n$logs")
            }
            engine.await(EngineStatus.ACTIVE)
            assertEquals(0, engine.report().retriedConnections)
            // Lookups are wrong, so nobody has to try the direct way to know that it's blocked.
            Thread.sleep(300)
            assertEquals(0, network.blockedConnections.get())
            engine.stop()
        }
    }

    @Test
    fun `turns itself off on a new network without a block`() {
        block()
        learn()
        network.state = mobile
        network.poisonedDns = false
        network.filtering = Filtering.NONE
        val engine = engine()
        engine.start()
        engine.await(EngineStatus.DISABLED)
        assertEquals(Plan.PASSTHROUGH, engine.plan)
        assertEquals(EngineStatus.ACTIVE, network.statuses.last { it != EngineStatus.DISABLED })
    }

    @Test
    fun `prefers the direct way when it works, even if it's slower`() {
        network.filtering = Filtering.DELAY_BY_RECORD
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.DISABLED)
        assertEquals(Plan.PASSTHROUGH, engine.plan)
        assertFalse(EngineStatus.ACTIVE in network.statuses)
    }

    @Test
    fun `survives a moment without a connection at the start`() {
        block()
        learn()
        network.lost.set(6)
        val engine = engine()
        val proxy = engine.proxy()
        engine.start()
        val duration = measureTime { assertEquals('H'.code, proxy.request()) }
        assertTrue(duration < 4.seconds, "$duration\n$logs")
        engine.await(EngineStatus.ACTIVE)
        assertTrue(engine.plan.engaged)
    }

    @Test
    fun `keeps what worked when nothing works for a while, and recovers by itself`() {
        block()
        learn()
        network.filtering = Filtering.RESET_BY_HANDSHAKE
        val engine = engine()
        engine.start()
        val plan = plan(engine)
        engine.await(EngineStatus.UNSUPPORTED_NETWORK)
        assertEquals(plan, engine.plan)
        assertEquals(plan.strategy.id, store().profile(network.state.id)?.strategy)

        network.filtering = Filtering.RESET_BY_RECORD
        val duration = measureTime { engine.await(EngineStatus.ACTIVE) }
        assertTrue(duration < 5.seconds, "$duration\n$logs")
    }

    private fun plan(engine: NetworkEngine): Plan {
        engine.awaitReady()
        return engine.plan.also { assertTrue(it.engaged) }
    }

    @Test
    fun `gets around a filter that blocks servers for a while`() {
        network.filtering = Filtering.DROP_BY_RECORD
        network.punishes = true
        network.severalAddresses = true
        val engine = engine(Consent.GRANTED)
        val proxy = engine.proxy()
        engine.start()
        assertEquals('H'.code, proxy.request())
        engine.await(EngineStatus.ACTIVE)
        assertTrue(network.blockedConnections.get() > 0)
        assertEquals('H'.code, proxy.request(GATEWAY_HOST))
    }

    @Test
    fun `uses known addresses when there's no way to look them up`() {
        block()
        network.secureDnsDown = true
        network.wellKnown = true
        val engine = engine(Consent.GRANTED)
        val proxy = engine.proxy()
        engine.start()
        assertEquals('H'.code, proxy.request())
        engine.await(EngineStatus.ACTIVE)
        assertTrue(engine.plan.secureDns)
    }

    @Test
    fun `remembers addresses for the next start`() {
        block()
        learn()
        assertEquals(setOf(API_HOST, GATEWAY_HOST, CDN_HOST), store().load().keys)
        network.secureDnsDown = true
        val engine = engine()
        val proxy = engine.proxy()
        engine.start()
        assertEquals('H'.code, proxy.request())
        engine.await(EngineStatus.ACTIVE)
    }

    @Test
    fun `doesn't start over when the system finds out more about the network`() {
        block()
        network.state = network.state.copy(validated = false)
        val engine = engine(Consent.GRANTED)
        engine.start()
        Thread.sleep(100)
        network.state = network.state.copy(validated = true)
        engine.onNetworkChanged()
        engine.await(EngineStatus.ACTIVE)
        network.state = network.state.copy(ipv6 = true)
        engine.onNetworkChanged()
        Thread.sleep(200)
        assertEquals(EngineStatus.ACTIVE, engine.report().status)
        assertEquals(1, logs.count { it.startsWith("Checking the network") })
    }

    @Test
    fun `checks again when connections start to need help`() {
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.DISABLED)
        val proxy = engine.proxy()

        network.filtering = Filtering.RESET_BY_RECORD
        assertEquals('H'.code, proxy.request())
        assertEquals(EngineStatus.DISABLED, engine.report().status)
        assertEquals('H'.code, proxy.request(GATEWAY_HOST))
        engine.await(EngineStatus.ACTIVE)
        assertFalse(engine.plan.secureDns)
    }

    @Test
    fun `checks again when addresses turn out to be wrong`() {
        for (address in listOf(network.poison, NOWHERE)) {
            network.poisonedDns = false
            network.silentBlockPage = true
            network.poison = address
            network.state = network.state.copy(id = address)
            val engine = engine(Consent.GRANTED)
            engine.start()
            engine.await(EngineStatus.DISABLED)
            val proxy = engine.proxy()

            network.poisonedDns = true
            val duration = measureTime { assertEquals('H'.code, proxy.request(GATEWAY_HOST)) }
            assertTrue(duration < 4.seconds, "$address: $duration")
            engine.await(EngineStatus.ACTIVE)
            assertTrue(engine.plan.secureDns)
            engine.stop()
        }
    }

    @Test
    fun `doesn't hold connections up when no DNS server answers`() {
        val engine = engine(Consent.GRANTED, timeoutMs = 4_000)
        engine.start()
        engine.await(EngineStatus.DISABLED)
        val proxy = engine.proxy()
        network.secureDnsSilent = true
        network.filtering = Filtering.RESET_BY_RECORD
        val duration = measureTime { assertEquals('H'.code, proxy.request(GATEWAY_HOST)) }
        assertTrue(duration < 3.seconds, "$duration")
    }

    @Test
    fun `finds out that a network isn't blocked although one that looks the same was`() {
        network.filtering = Filtering.RESET_BY_RECORD
        learn()
        assertTrue(assertNotNull(store().profile(network.state.id)).strategy != Strategy.DIRECT.id)

        network.filtering = Filtering.RESET_PIECES
        val engine = engine()
        val proxy = engine.proxy()
        engine.start()
        engine.await(EngineStatus.DISABLED)
        assertEquals(Plan.PASSTHROUGH, engine.plan)
        assertEquals('H'.code, proxy.request())
    }

    @Test
    fun `keeps its plan while the system says that there's no network`() {
        block()
        learn()
        network.state = mobile
        network.poisonedDns = false
        network.filtering = Filtering.NONE
        val engine = engine()
        engine.start()
        engine.await(EngineStatus.DISABLED)

        network.state = NetworkState.OFFLINE
        engine.onNetworkChanged()
        engine.await(EngineStatus.CONNECTION_FAILED)
        assertEquals(Plan.PASSTHROUGH, engine.plan)
        // Nobody says that it's over.
        network.state = mobile
        engine.await(EngineStatus.DISABLED)
    }

    @Test
    fun `follows the device in the background, also back to where it was`() {
        block()
        learn()
        val home = network.state
        store().saveProfile(mobile.id, NetworkProfile(Strategy.DIRECT.id, secureDns = false, directCheckedAt = 0))
        val engine = engine()
        engine.start()
        engine.await(EngineStatus.ACTIVE)
        val plan = engine.plan

        engine.setForeground(false)
        for ((state, expected) in listOf(mobile to Plan.PASSTHROUGH, home to plan, mobile to Plan.PASSTHROUGH)) {
            network.state = state
            engine.onNetworkChanged()
            assertEquals(expected, engine.plan)
        }
        // Once to learn, and once at the start.
        assertEquals(2, logs.count { it.startsWith("Checking the network") })
    }

    @Test
    fun `checks less and less often when that doesn't help`() {
        var time = 1_000_000_000L
        val engine = engine(Consent.GRANTED, timeoutMs = 15_000, now = { time })
        engine.start()
        engine.await(EngineStatus.DISABLED)
        fun checks() = logs.count { it.startsWith("Checking the network: Several") }

        repeat(60) {
            repeat(3) { engine.onFirstAnswer(java.io.IOException(), "dead.example.com") }
        }
        assertEquals(0, checks())
        repeat(60) {
            repeat(3) { engine.onFirstAnswer(java.io.IOException(), API_HOST) }
            engine.onAnswer(API_HOST, Strategy.DIRECT)
            Thread.sleep(50)
            engine.await(EngineStatus.DISABLED)
            time += 1_000
        }
        // After 0, 5, 15, and 35 seconds.
        assertTrue(checks() in 2..4, "${checks()}")
    }

    @Test
    fun `takes a failed lookup for what it is`() {
        network.systemDnsDown = true
        learn()
        assertEquals(0, store().profile(network.state.id)?.directCheckedAt)
        network.systemDnsDown = false
        val engine = engine()
        engine.start()
        engine.await(EngineStatus.DISABLED)
        assertEquals(Plan.PASSTHROUGH, engine.plan)
    }

    @Test
    fun `keeps helping while the user lets it check again`() {
        block()
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.ACTIVE)
        val proxy = engine.proxy()
        repeat(3) {
            engine.recheck()
            val duration = measureTime { assertEquals('H'.code, proxy.request()) }
            assertTrue(duration < 2.seconds, "$duration\n$logs")
            assertTrue(engine.plan.engaged)
        }
        engine.await(EngineStatus.ACTIVE)
    }

    @Test
    fun `serves many connections at once`() {
        block()
        learn()
        val engine = engine()
        val proxy = engine.proxy()
        engine.start()
        val answers = java.util.Collections.synchronizedList(mutableListOf<Int>())
        val start = TimeSource.Monotonic.markNow()
        List(40) { thread { answers += proxy.request(listOf(API_HOST, GATEWAY_HOST, CDN_HOST)[it % 3]) } }.forEach { it.join() }
        assertEquals(List(40) { 'H'.code }, answers.toList())
        assertTrue(start.elapsedNow() < 5.seconds, "${start.elapsedNow()}")
        assertEquals(40, engine.report().proxiedConnections)
        assertEquals(0, engine.report().failedConnections)
    }

    @Test
    fun `tries the normal way for others' servers, and learns nothing about Discord from them`() {
        network.filtering = Filtering.RESET_BY_RECORD
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.ACTIVE)
        val usual = engine.plan.strategy
        assertEquals(listOf(usual, Strategy.DIRECT), engine.strategiesFor("example.com").take(2))
        assertFalse(Strategy.DIRECT in engine.strategiesFor(API_HOST))

        for (i in 1..5) engine.onAnswer("$i.example.com", Strategy.DIRECT, setOf(usual))
        assertEquals(usual, engine.plan.strategy)
        assertEquals(Strategy.DIRECT, engine.strategiesFor("1.example.com").first())
        assertEquals(usual, engine.strategiesFor("6.example.com").first())
    }

    @Test
    fun `changes nothing anymore after the user turned it off`() {
        val engine = engine(Consent.GRANTED)
        engine.start()
        engine.await(EngineStatus.DISABLED)
        val proxy = engine.proxy()
        network.filtering = Filtering.RESET_BY_RECORD
        assertEquals('H'.code, proxy.request())
        assertNotEquals(Strategy.DIRECT, engine.strategiesFor(API_HOST).first())

        engine.answerConsent(false)
        assertEquals(listOf(Strategy.DIRECT), engine.strategiesFor(API_HOST))
        val adjusted = engine.report().adjustedConnections
        assertFails { proxy.request() }
        assertEquals(adjusted, engine.report().adjustedConnections)
    }

    @Test
    fun `waits for nothing without the user's consent`() {
        network.lost.set(1_000)
        val engine = engine(timeoutMs = 60_000)
        engine.start()
        val duration = measureTime { engine.awaitReady() }
        assertTrue(duration < 500.milliseconds, "$duration")
    }
}
