package app.veylcord.xposed.network

import android.content.BroadcastReceiver
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.Proxy
import android.os.Handler
import android.os.Looper
import android.system.ErrnoException
import android.system.Os
import app.veylcord.Logger
import app.veylcord.xposed.hook
import app.veylcord.xposed.network.engine.LocalProxy
import app.veylcord.xposed.network.engine.ProxyStatus
import java.util.Collections
import java.util.WeakHashMap

/**
 * Points the host app's networking libraries to the [LocalProxy]. Nothing here is visible outside the app's process.
 *
 * - What uses Java's sockets asks `ProxySelector` for every connection, which reads the system properties.
 * - Chromium's network stack (Cronet and WebView) reads the same properties, but only at first and when it hears that the
 *   proxy changed. It keeps a receiver that's never called by the system, for apps that want to tell it themselves.
 * - Native libraries read the environment, usually once.
 */
internal class ProxySettings(private val context: Context, private val log: Logger) {
    private val connectivity = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private val handler = Handler(Looper.getMainLooper())
    private val listeners: MutableSet<BroadcastReceiver> =
        Collections.synchronizedSet(Collections.newSetFromMap(WeakHashMap()))

    /** The proxy that should be in use. Only set on the main thread. */
    private var port: Int? = null

    @Volatile
    var status = ProxyStatus.OFF
        private set

    /** Has to be called before the app sets up its networking libraries. */
    fun install() {
        ContextWrapper::class.java.declaredMethods.filter { it.name == "registerReceiver" }.forEach { method ->
            method.hook {
                after {
                    val receiver = args[0] as? BroadcastReceiver ?: return@after
                    // Nothing can match this filter. That's how to tell Chromium's receiver, whatever it's called here.
                    if ((args[1] as? IntentFilter)?.countActions() == 0) listeners += receiver
                }
            }
        }

        // The system resets the properties when the device's proxy changes, and Chromium does the same with its own.
        val reset = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                // The others get to know about the same change before or after this, so once isn't enough.
                for (delay in RESET_MS) handler.postDelayed(::renew, delay)
            }
        }
        context.registerReceiver(reset, IntentFilter(Proxy.PROXY_CHANGE_ACTION))
    }

    /** Uses the proxy from now on, unless the device has one of its own. */
    fun apply(port: Int) {
        this.port = port
        update()
    }

    /** Goes back to direct connections. */
    fun withdraw() {
        port = null
        update()
    }

    fun fail() {
        status = ProxyStatus.FAILED
    }

    /**
     * Also lets native libraries know. There's no way to take that back, and it isn't safe once other threads may read the
     * environment, so this is only for the very start.
     */
    fun applyToEnvironment(port: Int) {
        if (status != ProxyStatus.ON || VARIABLES.any { System.getenv(it) != null }) return
        try {
            Os.setenv(VARIABLES.first(), "http://${LocalProxy.HOST}:$port", true)
        } catch (e: ErrnoException) {
            log.w("Couldn't tell native libraries about the proxy", e)
        }
    }

    /** Sets everything again if something else changed it. Call on the main thread. */
    fun update() {
        val port = port
        val ours = System.getProperty(HOST_PROPERTY) == LocalProxy.HOST
        when {
            port == null -> {
                if (ours) set(null)
                if (status != ProxyStatus.FAILED) status = ProxyStatus.OFF
            }

            hasOtherProxy(ours) -> status = ProxyStatus.REPLACED

            else -> {
                if (!ours || System.getProperty(PORT_PROPERTY) != "$port" || status != ProxyStatus.ON) set(port)
                status = ProxyStatus.ON
            }
        }
    }

    /** Sets everything again, whether or not it looks like something else changed it. */
    private fun renew() {
        if (status == ProxyStatus.ON) status = ProxyStatus.OFF
        update()
    }

    private fun hasOtherProxy(ours: Boolean): Boolean {
        if (!ours && !System.getProperty(HOST_PROPERTY).isNullOrEmpty()) return true
        return connectivity.defaultProxy != null
    }

    private fun set(port: Int?) {
        if (port == null) {
            System.clearProperty(HOST_PROPERTY)
            System.clearProperty(PORT_PROPERTY)
        } else {
            System.setProperty(HOST_PROPERTY, LocalProxy.HOST)
            System.setProperty(PORT_PROPERTY, "$port")
        }
        // Without extras, it takes over the properties.
        val intent = Intent(Proxy.PROXY_CHANGE_ACTION)
        for (listener in synchronized(listeners) { listeners.toList() }) {
            try {
                listener.onReceive(context, intent)
            } catch (e: Exception) {
                log.w("Couldn't tell a networking library about the proxy", e)
            }
        }
    }

    private companion object {
        /** Only for TLS. The engine can't do anything for the rest. */
        const val HOST_PROPERTY = "https.proxyHost"
        const val PORT_PROPERTY = "https.proxyPort"
        val VARIABLES = listOf("HTTPS_PROXY", "https_proxy", "ALL_PROXY", "all_proxy")

        val RESET_MS = listOf(0L, 1_000L)
    }
}
