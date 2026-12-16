package app.veylcord.xposed.network.engine

import java.io.IOException
import java.net.InetAddress
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutionException
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicBoolean

/** The device's current default network. */
internal data class NetworkState(
    /** Tells networks apart without revealing them. */
    val id: String,
    /** What kind of network this is, like "Wi-Fi". */
    val name: String,
    val online: Boolean,
    /** Whether the system got through to the internet on it. */
    val validated: Boolean,
    /** Whether the network wants the user to sign in first. */
    val captivePortal: Boolean = false,
    val ipv6: Boolean = false,
) {
    companion object {
        val OFFLINE = NetworkState(id = "", name = "None", online = false, validated = false)
    }
}

/** What the engine needs to know from the device. */
internal interface NetworkEnvironment {
    fun currentNetwork(): NetworkState

    /** Looks up a host with the system's resolver, without going through the engine. */
    fun systemLookup(host: String): List<InetAddress>
}

/** How to treat the app's connections. */
internal data class Plan(val strategy: Strategy, val secureDns: Boolean) {
    val engaged get() = strategy != Strategy.DIRECT || secureDns

    companion object {
        /** Leave everything alone. */
        val PASSTHROUGH = Plan(Strategy.DIRECT, secureDns = false)
    }
}

/**
 * Decides how the app's connections have to be made to reach Discord on the current network.
 *
 * Whatever worked on this network before, or on the last one that needed help, is in use from the first moment. Checks
 * run next to the app's own connections then (see [Prober]), and the app's connections tell what works as well. Only if
 * nothing is known yet, the first connections wait until something got through.
 *
 * Without the user's consent, it only finds out whether Discord can be reached, and leaves everything alone.
 *
 * All decisions are made on one thread, one at a time. The hooks and the proxy only read them, and report what they see.
 */
internal class NetworkEngine(
    private val environment: NetworkEnvironment,
    private val store: NetworkStore,
    private val prober: Prober,
    private val secureDns: SecureDns,
    private val distances: Distances,
    private val workers: Workers,
    private val strategies: List<Strategy> = Strategy.entries,
    private val log: EngineLog = EngineLog(),
    private val now: () -> Long = System::currentTimeMillis,
    private val proxyStatus: () -> ProxyStatus = { ProxyStatus.OFF },
    /** Called on the engine's thread after every status change. */
    private val onStatus: (EngineStatus) -> Unit = {},
) {
    private enum class Mode {
        /** Starts with what is known. */
        NORMAL,

        /** Tries everything, as if nothing was known. */
        THOROUGH,

        /**
         * Starts with the methods that hide the most. Some filters block a server completely for a while once they saw a
         * name they don't like, so this may be the only way to find out what works.
         */
        DISCREET,
    }

    /** How the system's answer for Discord compares to the real one, and whether to use secure DNS because of that. */
    private enum class SystemDns(val order: List<Boolean>) {
        RIGHT(listOf(false, true)),
        WRONG(listOf(true)),

        /** There's no answer, or only an old one to compare it to. That doesn't have to mean a block. */
        UNSURE(listOf(true, false)),

        /** There's nothing to compare it to, or the user doesn't want to ask anyone else. */
        UNKNOWN(listOf(false)),
    }

    private val controller = ScheduledThreadPoolExecutor(1) { Thread(it, "veylcord-net").apply { isDaemon = true } }
        .apply {
            setKeepAliveTime(10, TimeUnit.SECONDS)
            allowCoreThreadTimeOut(true)
            removeOnCancelPolicy = true
        }

    private val lock = Any()

    /** Holds the app's connections back while nothing is known about how to make them. Replaced to close it again. */
    @Volatile
    private var gate = CountDownLatch(1)

    // Guarded by lock.
    private var gateClosedAt = 0L
    private var pending: ScheduledFuture<*>? = null
    private var running: Cancellation? = null
    private var stopped = false
    private var foreground = false
    private var outdated = false
    private var evaluated: NetworkState? = null

    /** The network that [ranking] and [exceptions] are about. */
    private var learningOn: String? = null
    private var retries = 0
    private var failureStreak = 0
    private var recheckAllowedAt = 0L
    private var recheckDelay = MIN_RECHECK_MS
    private var connections = 0
    private var proxied = 0
    private var adjusted = 0
    private var retried = 0
    private var failed = 0
    private val ranking = Ranking(strategies)

    /** Hosts that the strategy in use didn't get through to, and what did. Never logged or saved. */
    private val exceptions = mutableMapOf<String, Strategy>()

    private var status = EngineStatus.INITIALIZING
    private var reason = "Starting"
    private var checks: ProbeResult? = null
    private var checkedAt: Long? = null
    private var startedAt: Long? = null
    private var initDuration: Long? = null
    private var firstConnection: Long? = null
    private var lastSuccessAt: Long? = null

    @Volatile
    var plan: Plan = Plan.PASSTHROUGH
        private set

    /** Call with the [lock]. */
    private fun switchTo(plan: Plan) {
        if (this.plan == plan) return
        this.plan = plan
        exceptions.clear()
    }

    // region Lifecycle

    /** Starts the engine. Does nothing if it already runs. */
    fun start() {
        synchronized(lock) {
            if (startedAt != null || stopped) return
            startedAt = now()
            gateClosedAt = now()
        }
        request("Starting")
    }

    /** Stops everything, and leaves connections alone from now on. The engine can't be started again. */
    fun stop() {
        synchronized(lock) {
            stopped = true
            running?.cancel()
            switchTo(Plan.PASSTHROUGH)
            status = EngineStatus.DISABLED
            reason = "Stopped"
            gate.countDown()
        }
        controller.shutdownNow()
        workers.close()
    }

    /** While the app is in the background, nothing is checked, and a change of networks only switches plans. */
    fun setForeground(value: Boolean) {
        val catchUp = synchronized(lock) {
            foreground = value
            value && outdated
        }
        if (catchUp) request("The network changed in the background")
    }

    /** Call when anything about the device's network may have changed, once the changes settled. */
    fun onNetworkChanged() {
        val network = environment.currentNetwork()
        synchronized(lock) {
            val last = evaluated
            if (stopped || startedAt == null) return
            if (network == last) {
                // In the meantime, it may have been another one.
                if (outdated && network.online) likelyPlan(network)?.let(::switchTo)
                return
            }
            val sameAccess = last != null && network.id == last.id && network.online == last.online &&
                network.captivePortal == last.captivePortal
            val settled = status == EngineStatus.ACTIVE || status == EngineStatus.DISABLED
            if (sameAccess && (settled || running != null)) {
                // Android found out more about the network. That's no reason to start over.
                evaluated = network
                return
            }

            retries = 0
            recheckDelay = MIN_RECHECK_MS
            recheckAllowedAt = 0
            // The app connects again right now, and not only after a check.
            if (last != null && network.online) likelyPlan(network)?.let(::switchTo)
            if (!foreground && last != null) {
                outdated = true
                return
            }
        }
        request("The network changed")
    }

    // endregion

    // region User actions

    fun answerConsent(granted: Boolean) {
        store.updateSettings { it.copy(consent = if (granted) Consent.GRANTED else Consent.DENIED) }
        log.info(if (granted) "Turned on by the user" else "Turned off by the user")
        synchronized(lock) {
            request("The settings changed")
            // That has to work right away, whatever the check is doing.
            if (!granted) switchTo(Plan.PASSTHROUGH)
        }
    }

    fun setSecureDns(allowed: Boolean) {
        store.updateSettings { it.copy(secureDns = allowed) }
        request("The settings changed")
    }

    /** Compares all methods again, as if this network was new. What's in use stays in use until there's a result. */
    fun recheck() {
        synchronized(lock) { retries = 0 }
        request("Requested by the user", Mode.THOROUGH)
    }

    // endregion

    // region The app's connections

    /**
     * Waits while nothing is known about how to make connections, for at most [MAX_WAIT_MS].
     * That's only the case if the user wants help, and no network needed any before.
     */
    fun awaitReady() {
        val gate = gate
        if (gate.count == 0L) return
        val remaining = synchronized(lock) {
            if (startedAt == null) return
            gateClosedAt + MAX_WAIT_MS - now()
        }
        if (remaining <= 0) return
        try {
            gate.await(remaining, TimeUnit.MILLISECONDS)
        } catch (_: InterruptedException) {
            // The app gave up on the connection, and has to notice that itself.
            Thread.currentThread().interrupt()
        }
    }

    private fun openGate() = synchronized(lock) { gate.countDown() }

    private fun closeGate() = synchronized(lock) {
        if (!stopped && gate.count == 0L) {
            gate = CountDownLatch(1)
            gateClosedAt = now()
        }
    }

    /** Looks up a host for the app, or returns null to leave it to the system. */
    fun lookup(host: String): List<InetAddress>? = if (plan.secureDns) secureLookup(host) else null

    /** Replaces the system's answer (null if it failed) if the network can't have meant it, or returns null to keep it. */
    fun correctLookup(host: String, answer: List<InetAddress>?): List<InetAddress>? {
        val plan = plan
        if (!plan.engaged || plan.secureDns || !store.settings.secureDns) return null
        if (answer != null && answer.none { it.isBogus }) return null
        return secureLookup(host)
    }

    /**
     * Looks up a host that the engine connects to for the app.
     *
     * @throws IOException if it has no address.
     */
    fun resolve(host: String): List<InetAddress> {
        if (!isPublicName(host)) return environment.systemLookup(host)
        lookup(host)?.let { return it }
        val answer = try {
            systemLookup(host)
        } catch (_: ConnectionException) {
            null
        }
        return correctLookup(host, answer) ?: answer ?: throw UnknownHostException(host)
    }

    /**
     * Looks up a host over secure DNS when what [resolve] returned leads nowhere. If that came from there as well, there
     * may be a newer answer by now. Returns null if the user doesn't allow it, or there's no answer in time.
     */
    fun resolveOtherwise(host: String, timeoutMs: Long = LOOKUP_TIMEOUT_MS): List<InetAddress>? {
        val settings = store.settings
        val possible = settings.consent == Consent.GRANTED && settings.secureDns && isPublicName(host)
        return if (possible) secureLookup(host, timeoutMs) else null
    }

    private fun secureLookup(host: String, timeoutMs: Long = LOOKUP_TIMEOUT_MS): List<InetAddress>? = try {
        secureDns.resolve(host, ipv6 = synchronized(lock) { evaluated }?.ipv6 == true, timeoutMs = timeoutMs)
    } catch (_: IOException) {
        null
    } catch (_: InterruptedException) {
        Thread.currentThread().interrupt()
        null
    }

    /** The strategies to try for a connection to [host], until one gets an answer. */
    fun strategiesFor(host: String): List<Strategy> = synchronized(lock) {
        if (store.settings.consent != Consent.GRANTED) return listOf(plan.strategy)
        val usual = exceptions[host] ?: plan.strategy
        val others = ranking.alternativesTo(usual)
        when {
            usual == Strategy.DIRECT -> listOf(usual) + others
            // Others' servers aren't always blocked as well, and a few don't understand messages in pieces.
            !prober.isDiscord(host) -> listOf(usual, Strategy.DIRECT) + others
            // Connections also just get lost, so the usual one gets a second chance.
            else -> listOf(usual) + others.take(1) + usual + others.drop(1)
        }
    }

    /**
     * Call when a connection to [host] got an answer.
     *
     * @param unanswered Strategies that got none, although they had the time for it.
     */
    fun onAnswer(host: String, strategy: Strategy, unanswered: Set<Strategy> = emptySet()) {
        onFirstAnswer(null, host)
        if (store.settings.consent != Consent.GRANTED) return
        var adopted = false
        var recheck = false
        // What others' servers need says nothing about the filter in front of Discord's.
        val counts = prober.isDiscord(host)
        synchronized(lock) {
            if (counts) {
                ranking.worked(strategy)
                (unanswered - strategy).forEach(ranking::failed)
            }

            val usual = exceptions[host] ?: plan.strategy
            if (strategy == usual || usual !in unanswered) return
            retried++
            if (exceptions.size >= MAX_EXCEPTIONS) exceptions.clear()
            exceptions[host] = strategy
            if (counts && ranking.prefers(strategy, plan.strategy)) {
                // That's no exception anymore.
                if (plan.engaged) {
                    adopt(strategy)
                    adopted = true
                } else {
                    recheck = allowRecheck()
                }
            }
        }
        log.info("A connection only worked with \"${strategy.id}\"" + if (adopted) ". Using it for all of them now" else "")
        if (recheck) request("Several connections needed help")
    }

    private fun adopt(strategy: Strategy) {
        plan = plan.copy(strategy = strategy)
        exceptions.clear()
        val network = evaluated?.takeIf { it.online } ?: return
        store.profile(network.id)?.let { save(network, plan, it.directCheckedAt) }
    }

    fun onClientHello(desynced: Boolean, proxied: Boolean = false) = synchronized(lock) {
        connections++
        if (proxied) this.proxied++
        if (desynced) adjusted++
    }

    /** Call when what [resolve] returned for [host] led nowhere, but [resolveOtherwise] did better. */
    fun onWrongAddresses(host: String) {
        if (!prober.isDiscord(host)) return
        val recheck = synchronized(lock) { store.settings.consent == Consent.GRANTED && allowRecheck() }
        if (recheck) request("A connection needed another address")
    }

    /**
     * Call when one of the app's TLS connections got its first answer, or an error instead.
     *
     * @param host Where it went, if that's known.
     */
    fun onFirstAnswer(error: Throwable?, host: String? = null) {
        val recheck = synchronized(lock) {
            if (error == null) {
                lastSuccessAt = now()
                if (firstConnection == null) firstConnection = startedAt?.let { now() - it }
                failureStreak = 0
                return
            }
            failed++
            // Others' servers may be down, or blocked on purpose, like trackers.
            if (host != null && !prober.isDiscord(host)) return
            failureStreak++
            // Something changed on this network. Ignore single failures.
            failureStreak >= MAX_FAILURES && store.settings.consent != Consent.DENIED && allowRecheck()
        }
        if (recheck) request("Several connections failed")
    }

    /** Whether the app's connections may trigger a check now. Keeps them from doing so over and over. */
    private fun allowRecheck(): Boolean {
        val settled = status == EngineStatus.ACTIVE || status == EngineStatus.DISABLED
        val now = now()
        if (!settled || !foreground || running != null || now < recheckAllowedAt) return false
        // It was quiet for so long that this is something new.
        if (now - recheckAllowedAt > MAX_RETRY_MS) recheckDelay = MIN_RECHECK_MS
        failureStreak = 0
        recheckAllowedAt = now + recheckDelay
        recheckDelay = minOf(recheckDelay * 2, MAX_RETRY_MS)
        return true
    }

    // endregion

    fun report(): NetworkReport = synchronized(lock) {
        NetworkReport(
            status = status,
            reason = reason,
            consent = store.settings.consent,
            secureDnsAllowed = store.settings.secureDns,
            strategy = plan.strategy.id,
            alternatives =
                if (plan.engaged) (ranking.best() - plan.strategy - Strategy.DIRECT).map { it.id } else emptyList(),
            dnsServer = if (plan.secureDns) secureDns.preferred?.name ?: "Secure" else null,
            network = evaluated?.takeIf { it.online }?.name,
            startedAt = startedAt,
            initDurationMs = initDuration,
            firstConnectionMs = firstConnection,
            checkedAt = checkedAt,
            lookup = checks?.lookup?.toReport(),
            api = checks?.api?.toReport(),
            gateway = checks?.gateway?.toReport(),
            cdn = checks?.cdn?.toReport(),
            lastSuccessAt = lastSuccessAt,
            proxy = proxyStatus(),
            connections = connections,
            proxiedConnections = proxied,
            adjustedConnections = adjusted,
            retriedConnections = retried,
            failedConnections = failed,
            log = log.snapshot(),
        )
    }

    // region Evaluation

    /** Evaluates the network. Replaces an evaluation that's waiting or running, so there's never more than one. */
    private fun request(why: String, mode: Mode = Mode.NORMAL) = synchronized(lock) {
        if (stopped || startedAt == null) return@synchronized
        pending?.cancel(false)
        running?.cancel()
        pending = controller.schedule({ run(why, mode) }, 0, TimeUnit.MILLISECONDS)
    }

    private fun run(why: String, mode: Mode) {
        val cancellation = Cancellation()
        synchronized(lock) {
            if (stopped) return
            running = cancellation
            outdated = false
        }
        try {
            log.info("Checking the network: $why")
            evaluate(cancellation, mode)
        } catch (e: InterruptedException) {
            // Stopped.
        } catch (e: Throwable) {
            // Even errors can pass. For example, the system throws one when it has no threads left.
            if (!cancellation.isCancelled) {
                log.warn("The check failed unexpectedly: ${e.javaClass.simpleName}")
                settle(cancellation, plan, EngineStatus.CONNECTION_FAILED, "The check failed unexpectedly")
            }
        } finally {
            synchronized(lock) { if (running === cancellation) running = null }
        }
    }

    private fun evaluate(cancellation: Cancellation, mode: Mode) {
        val network = environment.currentNetwork()
        val settings = store.settings
        val granted = settings.consent == Consent.GRANTED
        val profile = store.profile(network.id)
        val first: Boolean
        synchronized(lock) {
            first = evaluated == null
            if (evaluated?.id != network.id) secureDns.reset()
            // Being offline for a moment is no reason to forget anything.
            if (network.online && learningOn != network.id) {
                learningOn = network.id
                distances.reset()
                exceptions.clear()
                ranking.reset(profile?.alternatives.orEmpty().mapNotNull(Strategy::of).filter { it in strategies })
            }
            evaluated = network
        }
        if (settings.consent == Consent.DENIED) {
            return settle(cancellation, Plan.PASSTHROUGH, EngineStatus.DISABLED, "Turned off in the settings")
        }

        // Android also says that there's no network while it holds the app back. What's in use may be right then.
        val likely = if (network.online || first) likelyPlan(network) else null
        synchronized(lock) { if (likely != null && !cancellation.isCancelled) switchTo(likely) }
        // Without consent, there's nothing to wait for.
        if (likely != null || !granted) openGate() else closeGate()

        if (!network.online) {
            return settle(cancellation, plan, EngineStatus.CONNECTION_FAILED, "There's no network connection")
        }
        if (network.captivePortal) {
            val reason = "This network wants you to sign in first"
            return settle(cancellation, plan, EngineStatus.CONNECTION_FAILED, reason)
        }
        update(cancellation, EngineStatus.INITIALIZING, "Checking the connection to Discord")

        if (likely?.engaged == true && mode == Mode.NORMAL) {
            val result = probe(likely, network, cancellation)
            if (result.usable) return confirm(network, likely, result, cancellation)
            log.info("${likely.describe()} failed: ${result.failure?.summary}")
            synchronized(lock) { ranking.failed(likely.strategy) }
        }

        var direct: ProbeResult? = null
        if (!granted || likely == Plan.PASSTHROUGH && mode == Mode.NORMAL) {
            direct = probe(Plan.PASSTHROUGH, network, cancellation)
            if (direct.complete) return confirm(network, Plan.PASSTHROUGH, direct, cancellation)

            val failure = direct.failure!!
            log.info("The direct connection failed: ${failure.summary}")
            // Without internet access, lookups and connections fail too. Only the rest is proof enough of a block.
            if (!failure.failure.looksBlocked || failure.failure.needsInternet && !network.validated) {
                val reason = if (failure.failure.looksBlocked) NO_INTERNET_REASON else failure.message!!
                return settle(cancellation, Plan.PASSTHROUGH, EngineStatus.CONNECTION_FAILED, reason, direct)
            }
            if (!granted) {
                return settle(
                    cancellation, Plan.PASSTHROUGH, EngineStatus.PERMISSION_REQUIRED,
                    "This network seems to block Discord. Allow the engine to help you connect", direct,
                )
            }
        }

        // What's known to be blocked doesn't have to be tried first. But it has to be tried: the block may be gone, or this
        // is another network that looks the same.
        val tryDirect = direct == null && mode != Mode.DISCREET
        val directFirst = mode == Mode.THOROUGH || profile == null || profile.strategy == Strategy.DIRECT.id
        val best = synchronized(lock) { ranking.best() }
        val order = when {
            mode == Mode.DISCREET -> strategies.reversed()
            directFirst -> listOf(Strategy.DIRECT) + best + listOfNotNull(likely?.strategy) + strategies
            else -> best + (strategies - Strategy.DIRECT) + Strategy.DIRECT
        }.distinct()

        val outcome = search(network, settings, order, tryDirect, mode, cancellation)
        val found = outcome.found
        if (found != null) {
            val directChecked = !found.plan.engaged || outcome.dns == SystemDns.WRONG || outcome.directFailed ||
                direct != null
            save(network, found.plan, if (directChecked) now() else profile?.directCheckedAt ?: 0)
            return settle(cancellation, found.plan, found.result)
        }

        val reached = outcome.reached
        val failure = reached?.result?.failure
        val (status, reason) = when {
            failure != null && !failure.failure.looksBlocked -> EngineStatus.CONNECTION_FAILED to failure.message!!
            Failure.NOT_APPLIED in outcome.failures -> EngineStatus.UNSUPPORTED_NETWORK to Failure.NOT_APPLIED.message
            !network.validated && outcome.failures.all { it.needsInternet } ->
                EngineStatus.CONNECTION_FAILED to NO_INTERNET_REASON

            else -> EngineStatus.UNSUPPORTED_NETWORK to BLOCKED_REASON
        }
        // Whatever caused this may be over in a moment, so stay with what's most likely to work.
        val plan = reached?.plan ?: likely ?: Plan.PASSTHROUGH
        settle(cancellation, plan, status, reason, reached?.result ?: direct ?: outcome.failed)
    }

    /** Applies a plan that passed its checks, and from time to time finds out whether it's still needed. */
    private fun confirm(network: NetworkState, plan: Plan, result: ProbeResult, cancellation: Cancellation) {
        synchronized(lock) { ranking.passed(plan.strategy) }
        val checkedAt = if (plan.engaged) store.profile(network.id)?.directCheckedAt ?: 0 else now()
        save(network, plan, checkedAt)
        settle(cancellation, plan, result)
        if (now() - checkedAt < DIRECT_RECHECK_MS) return

        // While lookups are wrong, there's no need to show the filter a direct connection.
        val dns = if (plan.secureDns) compareDns(network, store.settings, cancellation) else null
        val direct = if (dns == SystemDns.WRONG) null else probe(Plan.PASSTHROUGH, network, cancellation, offset = 1)
        if (direct?.complete == true) {
            save(network, Plan.PASSTHROUGH, now())
            settle(cancellation, Plan.PASSTHROUGH, direct)
        } else if (dns != SystemDns.UNSURE) {
            save(network, plan, now())
        }
    }

    private class Found(val plan: Plan, val result: ProbeResult)

    private class Outcome(
        val found: Found?,
        /** Got a secure connection, and then failed some other check. */
        val reached: Found?,
        /** Any of the results if nothing was found. */
        val failed: ProbeResult?,
        val failures: Set<Failure>,
        val directFailed: Boolean,
        val dns: SystemDns,
    )

    /**
     * Tries all plans that could work, nearly at once, and returns the first that passes all checks.
     *
     * The first that gets a secure connection to Discord is already in use from then on, so nobody has to wait for the
     * rest of the checks.
     */
    private fun search(
        network: NetworkState,
        settings: NetworkSettings,
        order: List<Strategy>,
        tryDirect: Boolean,
        mode: Mode,
        cancellation: Cancellation,
    ): Outcome {
        val dns = compareDns(network, settings, cancellation)
        val results = mutableListOf<Found>()
        val secured = mutableListOf<Found>()
        var directDone = CountDownLatch(0)
        val directSecured = AtomicBoolean()
        var applied = false

        fun use(plan: Plan) = synchronized(lock) {
            if (!applied && !cancellation.isCancelled) {
                applied = true
                switchTo(plan)
                openGate()
            }
        }

        /** On a slow network, others may be faster, although the direct way works as well. So let that finish first. */
        fun awaitDirect(cancellation: Cancellation) {
            cancellation.register(AutoCloseable { directDone.countDown() })
            val done = directDone.await(DIRECT_GRACE_MS, TimeUnit.MILLISECONDS)
            if (!done && directSecured.get()) directDone.await(DIRECT_FINISH_MS, TimeUnit.MILLISECONDS)
            cancellation.check()
        }

        fun attempt(plan: Plan, offset: Int, cancellation: Cancellation): Found {
            var isSecure = false
            val result = probe(plan, network, cancellation, offset) {
                isSecure = true
                if (!plan.engaged) directSecured.set(true)
                use(plan)
            }
            // If it worked, it has to win the race before anyone else gets to know.
            if (plan.engaged && result.complete) awaitDirect(cancellation)
            val found = Found(plan, result)
            val failure = result.failure
            if (failure == null || result.complete) {
                synchronized(lock) { ranking.passed(plan.strategy) }
                return found
            }
            if (!plan.engaged) directDone.countDown()
            log.info("${plan.describe()} failed: ${failure.summary}")
            if (!isSecure) synchronized(lock) { ranking.failed(plan.strategy) }
            synchronized(results) {
                results += found
                if (isSecure) secured += found
            }
            throw failure
        }

        fun outcome(found: Found?) = synchronized(results) {
            Outcome(
                found = found ?: results.find { it.result.usable },
                reached = secured.firstOrNull(),
                failed = results.firstOrNull()?.result,
                failures = results.mapTo(mutableSetOf()) { it.result.failure!!.failure },
                directFailed = results.any { !it.plan.engaged },
                dns = dns,
            )
        }

        for (secure in dns.order) {
            val plans = order.map { Plan(it, secure) }.filter { it.engaged || tryDirect }.withIndex().toList()
            // Where it's known to be blocked, it comes last, and nobody has to wait for it.
            directDone = CountDownLatch(if (plans.firstOrNull()?.value?.engaged == false) 1 else 0)
            try {
                val found = workers.race(
                    plans, { (_, plan) -> headStart(plan, mode) }, cancellation,
                    attempt = { (at, plan), own -> attempt(plan, at, own) },
                )
                return outcome(found)
            } catch (e: ConnectionException) {
                cancellation.check()
            }
            // The network knows the API's right address. Wrong ones for other hosts only matter once the API works.
            if (!secure && synchronized(results) { secured.isEmpty() }) break
        }
        return outcome(null)
    }

    private fun headStart(plan: Plan, mode: Mode) = when {
        mode == Mode.DISCREET -> DISCREET_STAGGER_MS
        // Nothing is better than no need for help, so give it some time.
        !plan.engaged -> DIRECT_STAGGER_MS
        else -> STAGGER_MS
    }

    private fun compareDns(network: NetworkState, settings: NetworkSettings, cancellation: Cancellation): SystemDns {
        if (!settings.secureDns) return SystemDns.UNKNOWN

        val answer = try {
            systemLookup(prober.apiHost)
        } catch (_: IOException) {
            emptyList()
        }
        fun List<InetAddress>.matches() = any { own -> answer.any { it.address.contentEquals(own.address) } }
        val remembered = secureDns.remembered(prober.apiHost)
        if (remembered?.matches() == true) return SystemDns.RIGHT
        if (remembered != null && answer.isEmpty()) return SystemDns.UNSURE

        val trusted = try {
            // With an answer from earlier, there's something to start with.
            val timeout = if (remembered != null) COMPARE_TIMEOUT_MS else LOOKUP_TIMEOUT_MS
            secureDns.resolve(prober.apiHost, network.ipv6, cancellation, fresh = true, timeoutMs = timeout)
        } catch (e: IOException) {
            cancellation.check()
            log.warn("No secure DNS server could be reached")
            return if (remembered != null) SystemDns.UNSURE else SystemDns.UNKNOWN
        }
        if (trusted.matches()) return SystemDns.RIGHT
        if (answer.isEmpty()) return SystemDns.UNSURE
        log.info("The network's DNS gives wrong answers")
        return SystemDns.WRONG
    }

    /**
     * @param offset Which of a host's addresses to use. Attempts at the same time use different ones, so that a filter that
     * blocks a server after one of them doesn't spoil the others.
     */
    private fun probe(
        plan: Plan,
        network: NetworkState,
        cancellation: Cancellation,
        offset: Int = 0,
        onSecured: () -> Unit = {},
    ): ProbeResult {
        val result = prober.probe(plan.strategy, cancellation, onSecured) { host ->
            val addresses =
                if (plan.secureDns) secureDns.resolve(host, network.ipv6, cancellation) else systemLookup(host)
            addresses.rotate(offset)
        }
        cancellation.check()
        return result
    }

    /** The system's resolver can't be cancelled, so stop waiting for it at some point. */
    private fun systemLookup(host: String): List<InetAddress> {
        val lookup = workers.submit { environment.systemLookup(host) }
        return try {
            lookup.get(LOOKUP_TIMEOUT_MS, TimeUnit.MILLISECONDS)
        } catch (e: ExecutionException) {
            throw ConnectionException(Failure.LOOKUP, e.cause)
        } catch (e: TimeoutException) {
            throw ConnectionException(Failure.LOOKUP, SocketTimeoutException())
        }
    }

    /**
     * What worked on this network before, as far as the user still allows it. On a new one, what worked on the last one
     * that needed help: the block is often the same everywhere, and a network without one lets it through as well.
     */
    private fun likelyPlan(network: NetworkState): Plan? {
        val settings = store.settings
        fun NetworkProfile.toPlan() =
            Strategy.of(strategy)?.takeIf { it in strategies }?.let { Plan(it, secureDns && settings.secureDns) }

        val known = store.profile(network.id)?.toPlan()
        if (settings.consent != Consent.GRANTED) return known?.takeIf { !it.engaged }
        return known ?: store.latestHelp()?.toPlan()?.takeIf { it.engaged }
    }

    private fun save(network: NetworkState, plan: Plan, directCheckedAt: Long) {
        val alternatives = synchronized(lock) { ranking.best() - plan.strategy }.map { it.id }
        store.saveProfile(network.id, NetworkProfile(plan.strategy.id, plan.secureDns, directCheckedAt, alternatives))
    }

    private fun update(cancellation: Cancellation, status: EngineStatus, reason: String) {
        synchronized(lock) {
            if (cancellation.isCancelled) return
            this.status = status
            this.reason = reason
        }
        onStatus(status)
    }

    /** Applies a plan that passed its checks. */
    private fun settle(cancellation: Cancellation, plan: Plan, checks: ProbeResult) =
        if (plan.engaged) settle(cancellation, plan, EngineStatus.ACTIVE, ACTIVE_REASON, checks)
        else settle(cancellation, plan, EngineStatus.DISABLED, NOT_NEEDED_REASON, checks)

    /** Applies the result of an evaluation. */
    private fun settle(
        cancellation: Cancellation,
        plan: Plan,
        status: EngineStatus,
        reason: String,
        checks: ProbeResult? = null,
    ) {
        synchronized(lock) {
            if (cancellation.isCancelled) return
            switchTo(plan)
            this.checks = checks
            if (checks != null) checkedAt = now()
            if (checks?.usable == true) lastSuccessAt = now()
            if (initDuration == null) initDuration = now() - startedAt!!
            scheduleRetry(status)
            openGate()
        }
        log.info("${status.label}: $reason" + if (plan.engaged) ". Using ${plan.describe()}" else "")
        update(cancellation, status, reason)
    }

    /** Problems may go away by themselves, often within seconds. Try again, less and less often. */
    private fun scheduleRetry(status: EngineStatus) {
        if (status != EngineStatus.CONNECTION_FAILED && status != EngineStatus.UNSUPPORTED_NETWORK) {
            retries = 0
            return
        }
        if (!foreground) {
            outdated = true
            return
        }
        val delay = minOf(MIN_RETRY_MS shl minOf(retries++, 10), MAX_RETRY_MS)
        pending = controller.schedule(::retry, delay, TimeUnit.MILLISECONDS)
    }

    private fun retry() {
        val discreet = synchronized(lock) {
            // The app went to the background in the meantime.
            if (!foreground) {
                outdated = true
                return
            }
            status == EngineStatus.UNSUPPORTED_NETWORK && retries % 2 == 0
        }
        tryAgain(discreet)
    }

    /** @param discreet See [Mode.DISCREET]. */
    internal fun tryAgain(discreet: Boolean) = run("Trying again", if (discreet) Mode.DISCREET else Mode.NORMAL)

    // endregion

    private fun Plan.describe() = "\"${strategy.id}\"" + if (secureDns) " with secure DNS" else ""

    companion object {
        private const val ACTIVE_REASON = "Helping you connect on a network that blocks Discord"
        private const val NOT_NEEDED_REASON = "Not needed, as Discord can be reached directly"
        private const val NO_INTERNET_REASON = "This network has no internet access"
        private const val BLOCKED_REASON = "This network blocks Discord in a way that the engine can't get around"

        const val MAX_WAIT_MS = 5_000L
        private const val LOOKUP_TIMEOUT_MS = 4_000L
        private const val COMPARE_TIMEOUT_MS = 1_500L
        private const val STAGGER_MS = 150L
        private const val DIRECT_STAGGER_MS = 500L
        private const val DIRECT_GRACE_MS = 1_000L
        private const val DIRECT_FINISH_MS = 5_000L
        private const val DISCREET_STAGGER_MS = 4_000L
        private const val MAX_FAILURES = 3
        private const val MAX_EXCEPTIONS = 64
        private const val MIN_RETRY_MS = 2_000L
        private const val MAX_RETRY_MS = 5 * 60_000L
        private const val MIN_RECHECK_MS = 5_000L
        private const val DIRECT_RECHECK_MS = 7 * 24 * 60 * 60_000L

        /** Whether the internet's DNS knows [host], rather than only this device or its local network. */
        fun isPublicName(host: String) =
            '.' in host && ':' !in host && !host.endsWith(".local") && host.any { it !in '0'..'9' && it != '.' }
    }
}

/** Without internet access, these happen too. */
private val Failure.needsInternet get() = this == Failure.LOOKUP || this == Failure.UNREACHABLE

/** The same elements, starting with another one. */
internal fun <T> List<T>.rotate(by: Int): List<T> = if (size < 2) this else (by % size).let { drop(it) + take(it) }

/** Addresses that no public host has, which filtering DNS servers like to answer with. */
private val InetAddress.isBogus
    get() = isAnyLocalAddress || isLoopbackAddress || isLinkLocalAddress || isSiteLocalAddress || isMulticastAddress
