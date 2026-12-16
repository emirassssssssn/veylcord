package app.veylcord.launcher

import android.content.Context
import android.os.Build
import android.os.SystemClock
import android.system.Os
import android.system.OsConstants
import java.io.IOException

/** What matters for a problem. Nothing in it says who the user is. */
internal data class Diagnostics(
    val launcher: String,
    val android: String,
    val device: String,
    val processors: String,
    /** In bytes. Newer phones can have 16 KB, which LSPatch isn't made for. */
    val pageSize: Long,
    val freeSpace: Long,
) {
    val hasUsualPageSize get() = pageSize == USUAL_PAGE_SIZE

    private companion object {
        const val USUAL_PAGE_SIZE = 4096L
    }
}

internal fun readDiagnostics(context: Context) = Diagnostics(
    launcher = "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})",
    android = "${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})",
    device = "${Build.MANUFACTURER} ${Build.MODEL}",
    processors = Build.SUPPORTED_ABIS.joinToString(),
    pageSize = Os.sysconf(OsConstants._SC_PAGESIZE),
    freeSpace = context.filesDir.usableSpace,
)

/** A text for someone who helps. It's in English, whatever the launcher's language is. */
internal fun reportOf(diagnostics: Diagnostics, state: State, servers: List<ServerCheck>, log: String): String =
    buildString {
        appendLine("Veylcord Launcher ${diagnostics.launcher}")
        appendLine("Android ${diagnostics.android}, ${diagnostics.device}")
        appendLine("Processor: ${diagnostics.processors}")
        appendLine("Memory pages: ${diagnostics.pageSize / 1024} KB, free space: ${diagnostics.freeSpace / 1_000_000} MB")
        appendLine(
            state.installed?.run {
                "Installed: Discord ${discord.name}, Veylcord ${module?.versionName ?: "?"}, own signature: $ours"
            } ?: "Installed: nothing",
        )
        state.target?.run { appendLine("Newest: Discord ${discord.name}, Veylcord $moduleName") }
        (state.run?.failure ?: state.failure ?: state.check.failure)?.run {
            appendLine("Last problem: $problem\n$details")
        }
        for (server in servers) appendLine("${server.host}: ${server.result ?: "not checked"}")
        if (log.isNotBlank()) append("\n").append(log.trim())
    }.trim()

/** Whether one of the servers that the launcher needs can be reached from this network. */
internal data class ServerCheck(val host: String, val result: Result? = null) {
    sealed interface Result {
        data class Reachable(val milliseconds: Long) : Result {
            override fun toString() = "reachable, $milliseconds ms"
        }

        data class Unreachable(val reason: String) : Result {
            override fun toString() = "unreachable, $reason"
        }
    }

    companion object {
        val HOSTS = listOf("github.com", "api.github.com") + Discord.MIRRORS.map(::hostOf)
    }
}

/** Asks [host] for its start page. Any answer counts, as only the way there matters. */
internal fun Opener.checkServer(
    host: String,
    scheme: String = "https",
    now: () -> Long = SystemClock::elapsedRealtime,
): ServerCheck {
    val start = now()
    val result = try {
        use("$scheme://$host/", { it.instanceFollowRedirects = false }) { it.responseCode }
        ServerCheck.Result.Reachable(now() - start)
    } catch (e: IOException) {
        ServerCheck.Result.Unreachable(withoutSecrets(e.toString()))
    }
    return ServerCheck(host, result)
}
