package app.veylcord.xposed.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import app.veylcord.xposed.network.engine.NetworkEnvironment
import app.veylcord.xposed.network.engine.NetworkState
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress
import okio.ByteString.Companion.encodeUtf8

/** Reads the device's network through the host app's `ACCESS_NETWORK_STATE` permission. */
internal class AndroidNetworkEnvironment(context: Context) : NetworkEnvironment {
    private val connectivity = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private val telephony = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager

    override fun currentNetwork(): NetworkState = try {
        val network = connectivity.activeNetwork
        val capabilities = network?.let(connectivity::getNetworkCapabilities)
        if (capabilities == null) NetworkState.OFFLINE
        else describe(capabilities, connectivity.getLinkProperties(network))
    } catch (_: SecurityException) {
        // Without the permission, just try. Some Android 11 builds also throw this by mistake.
        NetworkState(id = "unknown", name = "Unknown", online = true, validated = true)
    }

    private fun describe(capabilities: NetworkCapabilities, link: LinkProperties?): NetworkState {
        val name = when {
            capabilities.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> "VPN"
            capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            capabilities.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> MOBILE_DATA
            capabilities.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "Ethernet"
            else -> "Other"
        }
        val gateways = link?.routes.orEmpty().filter { it.isDefaultRoute }
        val traits =
            if (name == MOBILE_DATA) listOf(carrier())
            else traits(gateways.mapNotNull { it.gateway }, link?.dnsServers.orEmpty())

        return NetworkState(
            id = (listOf(name) + traits).joinToString("|").encodeUtf8().sha256().hex().take(16),
            name = name,
            online = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET),
            validated = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED),
            captivePortal = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL),
            ipv6 = gateways.any { it.destination.address is Inet6Address },
        )
    }

    /**
     * Enough to tell networks apart most of the time. Mixing two up costs a check, and nothing else.
     *
     * Only IPv4 addresses count if there are any. IPv6 ones arrive later than those, and can change all the time, so the
     * same network would look like a new one.
     */
    private fun traits(gateways: List<InetAddress>, dnsServers: List<InetAddress>): List<String> {
        fun List<InetAddress>.stable() = filterIsInstance<Inet4Address>().ifEmpty { this }.map { "$it" }.sorted()
        return gateways.stable() + dnsServers.stable()
    }

    /** Mobile networks give out new addresses with every connection, so only the carrier tells them apart. */
    private fun carrier(): String = try {
        val subscription = SubscriptionManager.getDefaultDataSubscriptionId()
        telephony?.createForSubscriptionId(subscription)?.networkOperator.orEmpty()
    } catch (_: RuntimeException) {
        // Not every device has one, and some builds want a permission for it.
        ""
    }

    override fun systemLookup(host: String): List<InetAddress> {
        engineLookup.set(true)
        try {
            return InetAddress.getAllByName(host).toList()
        } finally {
            engineLookup.remove()
        }
    }

    /** Calls [onChange] on the main thread once the default network stopped changing for a moment. */
    fun observe(onChange: () -> Unit) {
        val handler = Handler(Looper.getMainLooper())
        val changed = Runnable(onChange)

        // The state isn't reliable during the callback, and switching networks causes a burst of them.
        fun schedule() {
            handler.removeCallbacks(changed)
            handler.postDelayed(changed, SETTLE_MS)
        }

        connectivity.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) = schedule()
            override fun onLost(network: Network) = schedule()
            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) = schedule()
            override fun onLinkPropertiesChanged(network: Network, link: LinkProperties) = schedule()

            // While the system holds the app back to save power, it says that there's no network. Since Android 10.
            override fun onBlockedStatusChanged(network: Network, blocked: Boolean) = schedule()
        })
    }

    companion object {
        private const val MOBILE_DATA = "Mobile data"
        private const val SETTLE_MS = 250L

        /** Set while the engine itself asks the system's resolver, which has to be left alone then. */
        val engineLookup = ThreadLocal<Boolean>()
    }
}
