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
 * It first tries without any help. Only if that looks blocked, and the user agreed, it looks for a [Plan] that gets
 * through real checks (see [Prober]) and uses it for the app's connections from then on. What worked is remembered per
 * network, applied right away the next time, and checked again in the background.
 *
 * All decisions are made on one thread, one at a time. The hooks only read [plan] and report what they see.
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
    private val controller = ScheduledThreadPoolExecutor(1) { Thread(it, "veylcord-net").apply { isDaemon = true } }
        .apply {
            setKeepAliveTime(10, TimeUnit.SECONDS)
            allowCoreThreadTimeOut(true)
            removeOnCancelPolicy = true
        }

    /** Holds the app's first connections back until it's known how to make them. */
    private val ready = CountDownLatch(1)
    private val lock = Any()

    // Guarded by lock.
    private var pending: ScheduledFuture<*>? = null
    private var running: Cancellation? = null
    private var stopped = false
    private var foreground = false
    private var outdated = false
    private var evaluated: NetworkState? = null
    private var retries = 0
    private var failureStreak = 0
    private var recheckAllowedAt = 0L
    private var recheckDelay = MIN_RETRY_MS
    private var connections = 0
    private var proxied = 0
    private var adjusted = 0
    private var retried = 0
    private var failed = 0

    /** Hosts that the strategy in use didn't get through to, and what did. Never logged or saved. */
    private val exceptions = mutableMapOf<String, Strategy>()

    private var status = EngineStatus.INITIALIZING
    private var reason = "Starting"
    private var checks: ProbeResult? = null
    private var checkedAt: Long? = null
    private var startedAt: Long? = null
    private var initDuration: Long? = null
    private var lastSuccessAt: Long? = null

    @Volatile
    var plan: Plan = Plan.PASSTHROUGH
        private set

    // region Lifecycle

    /** Starts the engine. Does nothing if it already runs. */
    fun start() {
        synchronized(lock) {
            if (startedAt != null || stopped) return
            startedAt = now()
        }
        request("Starting")
    }

    /** Stops everything, and leaves connections alone from now on. The engine can't be started again. */
    fun stop() {
        synchronized(lock) {
            stopped = true
            running?.cancel()
            plan = Plan.PASSTHROUGH
            status = EngineStatus.DISABLED
            reason = "Stopped"
        }
        ready.countDown()
        controller.shutdownNow()
        workers.close()
    }

    /** While the app is in the background, nothing is checked, and a change of networks only switches profiles. */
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
            if (stopped || startedAt == null || network == evaluated) return
            retries = 0
            recheckDelay = MIN_RETRY_MS
            if (!foreground && evaluated != null) {
                outdated = true
                if (network.online) profilePlan(network)?.let { plan = it }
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
        request("The settings changed")
    }

    fun setSecureDns(allowed: Boolean) {
        store.updateSettings { it.copy(secureDns = allowed) }
        // Profiles may rely on it.
        environment.currentNetwork().takeIf { it.online }?.let { store.saveProfile(it.id, null) }
        request("The settings changed")
    }

    /** Checks everything again, as if this network was new. */
    fun recheck() {
        environment.currentNetwork().takeIf { it.online }?.let { store.saveProfile(it.id, null) }
        synchronized(lock) { retries = 0 }
        request("Requested by the user")
    }

    // endregion

    // region The app's connections

    /**
     * Waits until it's known how to make connections, for at most [MAX_WAIT_MS] after the start.
     * Never waits once there has been a result, or on a network with a known profile.
     */
    fun awaitReady() {
        if (ready.count == 0L) return
        val startedAt = synchronized(lock) { startedAt } ?: return
        val remaining = startedAt + MAX_WAIT_MS - now()
        if (remaining <= 0) return
        try {
            ready.await(remaining, TimeUnit.MILLISECONDS)
        } catch (_: InterruptedException) {
            // The app gave up on the connection, and has to notice that itself.
            Thread.currentThread().interrupt()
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
            environment.systemLookup(host)
        } catch (_: UnknownHostException) {
            null
        }
        return correctLookup(host, answer) ?: answer ?: throw UnknownHostException(host)
    }

    private fun secureLookup(host: String): List<InetAddress>? = try {
        secureDns.resolve(host, ipv6 = synchronized(lock) { evaluated }?.ipv6 == true)
    } catch (_: IOException) {
        null
    } catch (_: InterruptedException) {
        Thread.currentThread().interrupt()
        null
    }

    /** The strategies to try for a connection to [host], until one gets an answer. */
    fun strategiesFor(host: String): List<Strategy> = synchronized(lock) {
        if (store.settings.consent != Consent.GRANTED) return listOf(plan.strategy)
        val usual = listOfNotNull(exceptions[host], plan.strategy)
        (usual + Strategy.FALLBACKS.filter { it in strategies }).distinct()
    }

    /** Call when a connection to [host] got an answer with [strategy], but not with the one to try first. */
    fun onFallback(host: String, strategy: Strategy) {
        val adopted = synchronized(lock) {
            retried++
            if (exceptions.size >= MAX_EXCEPTIONS) exceptions.clear()
            exceptions[host] = strategy
            if (!plan.engaged || exceptions.values.count { it == strategy } < MAX_FAILURES) return@synchronized false
            // That's no exception anymore.
            plan = plan.copy(strategy = strategy)
            exceptions.clear()
            evaluated?.let { network ->
                store.profile(network.id)?.let { store.saveProfile(network.id, it.copy(strategy = strategy.id)) }
            }
            true
        }
        log.info("A connection only worked with \"${strategy.id}\"" + if (adopted) ". Using it for all of them now" else "")
    }

    fun onClientHello(desynced: Boolean, proxied: Boolean = false) = synchronized(lock) {
        connections++
        if (proxied) this.proxied++
        if (desynced) adjusted++
    }

    /** Call when one of the app's TLS connections got its first answer, or an error instead. */
    fun onFirstAnswer(error: Throwable?) {
        val recheck = synchronized(lock) {
            if (error == null) {
                lastSuccessAt = now()
                failureStreak = 0
                return
            }
            failed++
            failureStreak++

            // Something changed on this network. Ignore single failures, and don't check over and over.
            val settled = status == EngineStatus.ACTIVE || status == EngineStatus.DISABLED
            if (!settled || !foreground || running != null || failureStreak < MAX_FAILURES || now() < recheckAllowedAt) {
                return
            }
            if (store.settings.consent == Consent.DENIED) return
            failureStreak = 0
            recheckAllowedAt = now() + recheckDelay
            recheckDelay = minOf(recheckDelay * 2, MAX_RETRY_MS)
            true
        }
        if (recheck) request("Several connections failed")
    }

    // endregion

    fun report(): NetworkReport = synchronized(lock) {
        NetworkReport(
            status = status,
            reason = reason,
            consent = store.settings.consent,
            secureDnsAllowed = store.settings.secureDns,
            strategy = plan.strategy.id,
            dnsServer = if (plan.secureDns) secureDns.preferred?.name ?: "Secure" else null,
            network = evaluated?.takeIf { it.online }?.name,
            startedAt = startedAt,
            initDurationMs = initDuration,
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
    private fun request(why: String) = synchronized(lock) {
        if (stopped || startedAt == null) return@synchronized
        pending?.cancel(false)
        running?.cancel()
        pending = controller.schedule({ run(why) }, 0, TimeUnit.MILLISECONDS)
    }

    private fun run(why: String, discreet: Boolean = false) {
        val cancellation = Cancellation()
        synchronized(lock) {
            if (stopped) return
            running = cancellation
            outdated = false
        }
        try {
            log.info("Checking the network: $why")
            evaluate(cancellation, discreet)
        } catch (e: InterruptedException) {
            // Stopped.
        } catch (e: Exception) {
            if (!cancellation.isCancelled) {
                log.warn("The check failed unexpectedly: ${e.javaClass.simpleName}")
                settle(cancellation, Plan.PASSTHROUGH, EngineStatus.CONNECTION_FAILED, "The check failed unexpectedly")
            }
        } finally {
            synchronized(lock) { if (running === cancellation) running = null }
        }
    }

    /**
     * @param discreet Don't try the direct way first. Some filters block a server completely for a while once they saw
     * a name they don't like, so this may be the only way to find out what works.
     */
    private fun evaluate(cancellation: Cancellation, discreet: Boolean) {
        val network = environment.currentNetwork()
        val settings = store.settings
        synchronized(lock) {
            if (evaluated?.id != network.id) {
                secureDns.reset()
                distances.reset()
                exceptions.clear()
            }
            evaluated = network
        }

        if (settings.consent == Consent.DENIED) {
            return settle(cancellation, Plan.PASSTHROUGH, EngineStatus.DISABLED, "Turned off in the settings")
        }
        if (!network.online) {
            return settle(cancellation, plan, EngineStatus.CONNECTION_FAILED, "There's no network connection")
        }
        if (network.captivePortal) {
            return settle(
                cancellation, Plan.PASSTHROUGH, EngineStatus.CONNECTION_FAILED,
                "This network wants you to sign in first",
            )
        }
        update(cancellation, EngineStatus.INITIALIZING, "Checking the connection to Discord")

        // Start with what worked last time, and check it while the app is already using it.
        val known = profilePlan(network)
        var confirmed: ProbeResult? = null
        if (known != null) {
            synchronized(lock) { if (!cancellation.isCancelled) plan = known }
            ready.countDown()
            if (known.engaged) {
                confirmed = probe(known, network, cancellation).takeIf { it.usable }
                val directCheckedAt = store.profile(network.id)?.directCheckedAt ?: 0
                if (confirmed != null && now() - directCheckedAt < DIRECT_RECHECK_MS) {
                    return settle(cancellation, known, EngineStatus.ACTIVE, ACTIVE_REASON, confirmed)
                }
            }
        }

        val direct = if (discreet) null else probe(Plan.PASSTHROUGH, network, cancellation)
        if (direct?.complete == true) {
            save(network, Plan.PASSTHROUGH)
            return settle(
                cancellation, Plan.PASSTHROUGH, EngineStatus.DISABLED,
                "Not needed, as Discord can be reached directly", direct,
            )
        }
        if (known != null && confirmed != null) {
            save(network, known)
            return settle(cancellation, known, EngineStatus.ACTIVE, ACTIVE_REASON, confirmed)
        }

        if (direct != null) {
            val failure = direct.failure!!
            log.info("The direct connection failed: ${failure.summary}")
            // Without internet access, lookups and connections fail too. Only the rest is proof enough of a block.
            val needsInternet = failure.failure == Failure.LOOKUP || failure.failure == Failure.UNREACHABLE
            if (!failure.failure.looksBlocked || needsInternet && !network.validated) {
                val reason =
                    if (failure.failure.looksBlocked) "This network has no internet access" else failure.message!!
                return settle(cancellation, Plan.PASSTHROUGH, EngineStatus.CONNECTION_FAILED, reason, direct)
            }
        }
        if (settings.consent == Consent.UNASKED) {
            return settle(
                cancellation, Plan.PASSTHROUGH, EngineStatus.PERMISSION_REQUIRED,
                "This network seems to block Discord. Allow the engine to help you connect", direct,
            )
        }

        val (found, failures) = search(network, settings, discreet, cancellation)
        if (found != null) {
            val (plan, result) = found
            save(network, plan)
            return settle(cancellation, plan, EngineStatus.ACTIVE, ACTIVE_REASON, result)
        }
        store.saveProfile(network.id, null)
        settle(
            cancellation, Plan.PASSTHROUGH, EngineStatus.UNSUPPORTED_NETWORK,
            if (Failure.NOT_APPLIED in failures) Failure.NOT_APPLIED.message
            else "This network blocks Discord in a way that the engine can't get around",
            direct ?: synchronized(lock) { checks },
        )
    }

    /** Tries all plans that could work, the least intrusive ones first, or the other way around when [discreet]. */
    private fun search(
        network: NetworkState,
        settings: NetworkSettings,
        discreet: Boolean,
        cancellation: Cancellation,
    ): Pair<Pair<Plan, ProbeResult>?, Set<Failure>> {
        val failures = mutableSetOf<Failure>()
        var partial: Pair<Plan, ProbeResult>? = null

        for (secure in dnsOrder(network, settings, cancellation)) {
            val plans = strategies.map { Plan(it, secure) }.filter { it.engaged }
                .let { if (discreet) it.reversed() else it }
            try {
                val stagger = if (discreet) DISCREET_STAGGER_MS else STAGGER_MS
                return workers.race(plans, stagger, cancellation) { plan, attempt ->
                    val result = probe(plan, network, attempt)
                    if (!result.complete) {
                        val failure = result.failure!!
                        attempt.check()
                        log.info("${plan.describe()} failed: ${failure.summary}")
                        synchronized(failures) {
                            failures += failure.failure
                            if (result.usable && partial == null) partial = plan to result
                        }
                        throw failure
                    }
                    plan to result
                } to failures
            } catch (e: ConnectionException) {
                cancellation.check()
            }
        }
        return partial to failures
    }

    /** Whether to try with secure DNS, and in which order. */
    private fun dnsOrder(network: NetworkState, settings: NetworkSettings, cancellation: Cancellation): List<Boolean> {
        if (!settings.secureDns) return listOf(false)

        val trusted = try {
            secureDns.resolve(prober.apiHost, network.ipv6, cancellation)
        } catch (e: IOException) {
            cancellation.check()
            log.warn("No secure DNS server could be reached")
            return listOf(false)
        }
        val answer = try {
            systemLookup(prober.apiHost)
        } catch (_: IOException) {
            emptyList()
        }
        if (answer.any { own -> trusted.any { it.address.contentEquals(own.address) } }) return listOf(false, true)
        log.info("The network's DNS gives wrong answers")
        return listOf(true)
    }

    private fun probe(plan: Plan, network: NetworkState, cancellation: Cancellation): ProbeResult {
        val result = prober.probe(plan.strategy, cancellation) { host ->
            if (plan.secureDns) secureDns.resolve(host, network.ipv6, cancellation) else systemLookup(host)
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

    /** The plan that worked on a network before, if the user still allows it. */
    private fun profilePlan(network: NetworkState): Plan? {
        val profile = store.profile(network.id) ?: return null
        val settings = store.settings
        val plan = Plan(Strategy.of(profile.strategy)?.takeIf { it in strategies } ?: return null, profile.secureDns)
        val allowed = !plan.engaged || settings.consent == Consent.GRANTED && (settings.secureDns || !plan.secureDns)
        return plan.takeIf { allowed }
    }

    private fun save(network: NetworkState, plan: Plan) =
        store.saveProfile(network.id, NetworkProfile(plan.strategy.id, plan.secureDns, directCheckedAt = now()))

    private fun update(cancellation: Cancellation, status: EngineStatus, reason: String) {
        synchronized(lock) {
            if (cancellation.isCancelled) return
            this.status = status
            this.reason = reason
        }
        onStatus(status)
    }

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
            if (this.plan != plan) exceptions.clear()
            this.plan = plan
            this.checks = checks
            if (checks != null) checkedAt = now()
            if (checks?.usable == true) lastSuccessAt = now()
            if (initDuration == null) initDuration = now() - startedAt!!
            scheduleRetry(status)
        }
        ready.countDown()
        log.info("${status.label}: $reason" + if (plan.engaged) ". Using ${plan.describe()}" else "")
        update(cancellation, status, reason)
    }

    /** Problems may go away by themselves. Try again a few times, less and less often. */
    private fun scheduleRetry(status: EngineStatus) {
        val canRecover = status == EngineStatus.CONNECTION_FAILED || status == EngineStatus.UNSUPPORTED_NETWORK
        if (!canRecover || evaluated?.online != true) {
            if (!canRecover) retries = 0
            return
        }
        if (!foreground) {
            outdated = true
            return
        }
        if (retries >= MAX_RETRIES) return
        val delay = minOf(MIN_RETRY_MS shl retries++, MAX_RETRY_MS)
        pending = controller.schedule(::retry, delay, TimeUnit.MILLISECONDS)
    }

    private fun retry() {
        val discreet = synchronized(lock) {
            // The app went to the background in the meantime.
            if (!foreground) {
                outdated = true
                return
            }
            status == EngineStatus.UNSUPPORTED_NETWORK && retries % 2 == 1
        }
        tryAgain(discreet)
    }

    /** @param discreet See [evaluate]. */
    internal fun tryAgain(discreet: Boolean) = run("Trying again", discreet)

    // endregion

    private fun Plan.describe() = "\"${strategy.id}\"" + if (secureDns) " with secure DNS" else ""

    companion object {
        private const val ACTIVE_REASON = "Helping you connect on a network that blocks Discord"

        const val MAX_WAIT_MS = 5_000L
        private const val LOOKUP_TIMEOUT_MS = 4_000L
        private const val STAGGER_MS = 600L
        private const val DISCREET_STAGGER_MS = 8_000L
        private const val MAX_FAILURES = 3
        private const val MAX_EXCEPTIONS = 64
        private const val MAX_RETRIES = 6
        private const val MIN_RETRY_MS = 30_000L
        private const val MAX_RETRY_MS = 5 * 60_000L
        private const val DIRECT_RECHECK_MS = 24 * 60 * 60_000L

        /** Whether the internet's DNS knows [host], rather than only this device or its local network. */
        fun isPublicName(host: String) =
            '.' in host && ':' !in host && !host.endsWith(".local") && host.any { it !in '0'..'9' && it != '.' }
    }
}

/** Addresses that no public host has, which filtering DNS servers like to answer with. */
private val InetAddress.isBogus
    get() = isAnyLocalAddress || isLoopbackAddress || isLinkLocalAddress || isSiteLocalAddress || isMulticastAddress
