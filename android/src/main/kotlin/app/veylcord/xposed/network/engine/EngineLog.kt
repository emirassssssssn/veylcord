package app.veylcord.xposed.network.engine

import kotlinx.serialization.Serializable

@Serializable
internal class LogEntry(val time: Long, val level: String, val message: String)

/**
 * The engine's recent history, for the diagnostics.
 *
 * It's about the engine's own work only. Hosts the app connects to, addresses, and traffic never go in, and [redact]
 * makes sure of the parts that come from elsewhere.
 */
internal class EngineLog(
    private val now: () -> Long = System::currentTimeMillis,
    private val sink: (level: String, message: String) -> Unit = { _, _ -> },
) {
    private val entries = ArrayDeque<LogEntry>()

    fun info(message: String) = add("info", message)
    fun warn(message: String) = add("warn", message)

    fun snapshot(): List<LogEntry> = synchronized(entries) { entries.toList() }

    private fun add(level: String, message: String) {
        val text = redact(message)
        synchronized(entries) {
            if (entries.size == MAX_ENTRIES) entries.removeFirst()
            entries += LogEntry(now(), level, text)
        }
        sink(level, text)
    }

    companion object {
        private const val MAX_ENTRIES = 200

        private val URL = Regex("""\b\w+://\S+""")
        private val IPV4 = Regex("""\b\d{1,3}(\.\d{1,3}){3}\b""")
        private val IPV6 = Regex("""(?<![\w:])(?=[0-9a-fA-F:]*::|(?:[0-9a-fA-F]+:){4})[0-9a-fA-F:]{2,}(?![\w:])""")

        /** Discord's tokens, and any other long run of key-like characters. */
        private val SECRET = Regex("""[\w-]{20,}(\.[\w-]+)*""")

        fun redact(text: String): String = text
            .replace(URL, "<url>")
            .replace(SECRET, "<redacted>")
            .replace(IPV4, "<address>")
            .replace(IPV6, "<address>")
    }
}
