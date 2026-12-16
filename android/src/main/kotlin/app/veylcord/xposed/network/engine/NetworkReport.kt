package app.veylcord.xposed.network.engine

import java.text.DateFormat
import java.util.Date
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
internal enum class EngineStatus(val label: String) {
    /** Finding out whether, and how, Discord can be reached. */
    @SerialName("initializing")
    INITIALIZING("Initializing"),

    /** The engine is adjusting connections, and checks through it succeeded. */
    @SerialName("active")
    ACTIVE("Active"),

    /** The engine leaves connections alone, because it isn't needed or the user turned it off. */
    @SerialName("disabled")
    DISABLED("Disabled"),

    /** The engine is needed, but the user hasn't allowed it yet. */
    @SerialName("permission-required")
    PERMISSION_REQUIRED("Permission Required"),

    /** There's no working internet connection, or Discord itself has problems. */
    @SerialName("connection-failed")
    CONNECTION_FAILED("Connection Failed"),

    /** The network blocks Discord in a way that the engine can't help with. */
    @SerialName("unsupported-network")
    UNSUPPORTED_NETWORK("Unsupported Network"),
}

/** Whether the app's connections go through the [LocalProxy]. */
@Serializable
internal enum class ProxyStatus(val label: String) {
    @SerialName("on")
    ON("On"),

    @SerialName("off")
    OFF("Off"),

    /** The device or the app already uses a proxy, which stays in charge. */
    @SerialName("replaced")
    REPLACED("Off, as another proxy is in use"),

    @SerialName("failed")
    FAILED("Couldn't be started"),
}

@Serializable
internal class CheckReport(val ok: Boolean, val durationMs: Long, val detail: String? = null)

@Serializable
internal class NetworkReport(
    val status: EngineStatus,
    val reason: String,
    val consent: Consent,
    val secureDnsAllowed: Boolean,
    /** The [Strategy] in use. */
    val strategy: String,
    /** Other strategies that got through on this network, the best first. */
    val alternatives: List<String>,
    /** The DNS-over-HTTPS server in use, or null while lookups go to the system. */
    val dnsServer: String?,
    val network: String?,
    val startedAt: Long?,
    /** How long it took from the start to the first result. */
    val initDurationMs: Long?,
    /** How long it took from the start until one of the app's connections got an answer. */
    val firstConnectionMs: Long?,
    val checkedAt: Long?,
    val lookup: CheckReport?,
    val api: CheckReport?,
    val gateway: CheckReport?,
    val cdn: CheckReport?,
    val lastSuccessAt: Long?,
    val proxy: ProxyStatus,
    /** The app's TLS connections that the engine saw. The other numbers are parts of this one. */
    val connections: Int,
    val proxiedConnections: Int,
    val adjustedConnections: Int,
    /** Connections that only got an answer with another strategy than the one to try first. */
    val retriedConnections: Int,
    val failedConnections: Int,
    val log: List<LogEntry>,
) {
    /** The report for people, with the same parts as the settings screen. */
    fun toText(): String = buildString {
        fun line(name: String, value: String?) {
            appendLine("$name: ${value ?: "Not checked"}")
        }

        fun CheckReport.text() = (if (ok) "OK" else "Failed") + ", $durationMs ms" + detail?.let { " ($it)" }.orEmpty()
        fun Long.date() = DateFormat.getDateTimeInstance().format(Date(this))

        line("Engine", status.label)
        appendLine(reason)
        appendLine()
        line("Network", network ?: "None")
        line("Method", strategy)
        line("Other methods that work", alternatives.joinToString().ifEmpty { "None known" })
        line("DNS", dnsServer ?: "System")
        line("App proxy", proxy.label)
        line("First result", initDurationMs?.let { "$it ms after the start" } ?: "Not yet")
        line("First connection", firstConnectionMs?.let { "$it ms after the start" } ?: "None yet")
        appendLine()
        line("DNS resolution", lookup?.text())
        line("Discord API", api?.text())
        line("Gateway WebSocket", gateway?.text())
        line("Media (CDN)", cdn?.text())
        line("Last check", checkedAt?.date())
        line("Last successful connection", lastSuccessAt?.date() ?: "None yet")
        line(
            "Connections",
            "$connections seen ($proxiedConnections through the proxy), $adjustedConnections adjusted, " +
                "$retriedConnections repeated another way, $failedConnections failed",
        )

        if (log.isNotEmpty()) {
            val time = DateFormat.getTimeInstance()
            appendLine()
            appendLine("Log")
            for (entry in log) appendLine("${time.format(Date(entry.time))} ${entry.message}")
        }
    }
}

internal fun Check.toReport() = CheckReport(ok, durationMs, failure?.summary ?: detail)
