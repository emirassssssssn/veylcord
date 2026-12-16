package app.veylcord.xposed.network

import android.app.Activity
import android.app.AlertDialog
import android.app.Application
import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import app.veylcord.Logger
import app.veylcord.xposed.VeylcordConstants
import app.veylcord.xposed.network.engine.*
import java.io.File
import java.io.IOException
import java.lang.ref.WeakReference
import okio.FileSystem
import okio.Path.Companion.toOkioPath

/**
 * Runs the [NetworkEngine] in the host app: connects it to the app's lifecycle and the device's network, and talks to the
 * user. There's one per process. All callbacks here run on the main thread.
 */
internal class NetworkController(dataDir: String, context: Context, private val log: Logger) {
    private val handler = Handler(Looper.getMainLooper())
    private val environment = AndroidNetworkEnvironment(context)

    private val store = NetworkStore(
        FileSystem.SYSTEM,
        settingsFile = File(dataDir, "${VeylcordConstants.FILES_DIR}/network.json").toOkioPath(),
        profilesFile = File(dataDir, "${VeylcordConstants.CACHE_DIR}/network-profiles.json").toOkioPath(),
        addressesFile = File(dataDir, "${VeylcordConstants.CACHE_DIR}/network-addresses.json").toOkioPath(),
        onError = { log.w("Failed to access a file", it) },
    )

    private val workers = Workers()
    private val distances = Distances(AndroidSocketTuning, workers)
    val desync = Desync(AndroidSocketTuning, distances)
    private val connector = TlsConnector(desync, TlsStack::newSocketFactory)
    private val proxySettings = ProxySettings(context, log)

    val engine = NetworkEngine(
        environment = environment,
        store = store,
        prober = Prober(connector, workers),
        secureDns = SecureDns(connector, workers, addressBook = store),
        distances = distances,
        workers = workers,
        strategies = Strategy.entries.filter(desync::supports),
        log = EngineLog { level, message -> if (level == "warn") log.w(message) else log.i(message) },
        proxyStatus = { proxySettings.status },
        onStatus = { status -> handler.post { onStatus(status) } },
    )

    private val proxy = LocalProxy(engine, Dialer(engine, desync, workers), workers, AndroidSocketTuning::isOwnConnection)

    private var startedActivities = 0
    private var resumed = WeakReference<Activity>(null)
    private var consentDialog: AlertDialog? = null
    private var consentActivity = WeakReference<Activity>(null)

    /** The user just turned the engine on and waits for a result. */
    private var awaitingResult = false

    /** Parts of the app set up their connections once, and did so before the engine was turned on. */
    private var needsRestart = false
    private var startingProxy = false

    fun start(context: Context) {
        proxySettings.install()
        if (store.settings.consent == Consent.GRANTED) {
            TlsStack.preferStreams(log)
            val port = startProxy()
            useProxy(port)
            if (port != null) proxySettings.applyToEnvironment(port) else needsRestart = true
        } else {
            needsRestart = true
        }

        // The context is the application itself, as it has no application context yet.
        val application = context as? Application ?: context.applicationContext as? Application
        application?.registerActivityLifecycleCallbacks(ActivityObserver())

        try {
            environment.observe(engine::onNetworkChanged)
        } catch (e: SecurityException) {
            log.w("Can't observe the network, so changes are only noticed by failing connections", e)
        }
        engine.start()
    }

    fun turnOn() {
        TlsStack.preferStreams(log)
        awaitingResult = true
        engine.answerConsent(true)
        handler.post(::startProxyLater)
    }

    /** The proxy keeps running for connections that are still open, but doesn't change anything anymore. */
    fun turnOff() {
        awaitingResult = false
        engine.answerConsent(false)
        handler.post { proxySettings.withdraw() }
    }

    private fun startProxy(): Int? = try {
        proxy.start()
        proxy.port
    } catch (e: IOException) {
        log.w("The proxy couldn't be started", e)
        null
    }

    private fun useProxy(port: Int?) = if (port != null) proxySettings.apply(port) else proxySettings.fail()

    /** Once the app runs, the main thread has better things to do than to wait for the proxy. */
    private fun startProxyLater() {
        if (startingProxy) return
        startingProxy = true
        workers.submit {
            val port = startProxy()
            handler.post {
                startingProxy = false
                // The user may have turned it off in the meantime.
                if (store.settings.consent == Consent.GRANTED) useProxy(port)
            }
        }
    }

    private fun onStatus(status: EngineStatus) {
        // Without the proxy, only a part of the app gets help. Whatever was in the way may be gone.
        val retry = status != EngineStatus.INITIALIZING && proxySettings.status == ProxyStatus.FAILED
        if (retry && store.settings.consent == Consent.GRANTED) startProxyLater() else proxySettings.update()
        if (status == EngineStatus.PERMISSION_REQUIRED) askConsent()
        if (status == EngineStatus.INITIALIZING || !awaitingResult) return
        awaitingResult = false

        val activity = resumed.get() ?: return
        when {
            status == EngineStatus.UNSUPPORTED_NETWORK || status == EngineStatus.CONNECTION_FAILED ->
                NetworkDialogs.showDiagnostics(activity, this)

            status == EngineStatus.ACTIVE && needsRestart -> NetworkDialogs.askRestart(activity)
            status == EngineStatus.ACTIVE ->
                Toast.makeText(activity, "Veylcord found a way to connect", Toast.LENGTH_SHORT).show()
        }
    }

    /** Asks once. If the activity goes away before there's an answer, the next one asks instead. */
    private fun askConsent() {
        val activity = resumed.get() ?: return
        if (activity.isFinishing || consentDialog?.isShowing == true) return
        if (engine.report().status != EngineStatus.PERMISSION_REQUIRED) return
        consentActivity = WeakReference(activity)
        consentDialog = NetworkDialogs.askConsent(activity) { granted ->
            consentDialog = null
            if (granted) turnOn() else turnOff()
        }
    }

    private inner class ActivityObserver : Application.ActivityLifecycleCallbacks {
        override fun onActivityStarted(activity: Activity) {
            if (startedActivities++ == 0) engine.setForeground(true)
        }

        override fun onActivityStopped(activity: Activity) {
            if (--startedActivities == 0) engine.setForeground(false)
        }

        override fun onActivityResumed(activity: Activity) {
            resumed = WeakReference(activity)
            askConsent()
        }

        override fun onActivityPaused(activity: Activity) {
            if (resumed.get() === activity) resumed.clear()
        }

        override fun onActivityDestroyed(activity: Activity) {
            if (consentActivity.get() !== activity) return
            consentDialog?.dismiss()
            consentDialog = null
            askConsent()
        }

        override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
        override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
    }
}
