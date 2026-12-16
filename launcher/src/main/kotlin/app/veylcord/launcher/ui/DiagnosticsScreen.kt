package app.veylcord.launcher.ui

import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import app.veylcord.launcher.Diagnostics
import app.veylcord.launcher.R
import app.veylcord.launcher.ServerCheck
import app.veylcord.launcher.ServerCheck.Result

/** What helps to find a problem: the phone, the way to the servers, and what the launcher did. */
internal class DiagnosticsScreen(private val root: View, actions: Actions) {
    interface Actions {
        fun leave()
        fun checkServers()
        fun copyReport()
        fun clearLog()
    }

    private val context = root.context
    private val servers: LinearLayout = root.findViewById(R.id.servers)
    private val check: Button = root.findViewById(R.id.check_servers)
    private val log: TextView = root.findViewById(R.id.log)
    private val logTitle: ExpandRow = root.findViewById(R.id.log_expand)
    private val clearLog: RowView = root.findViewById(R.id.clear_log)

    init {
        TopBar(root, actions::leave)
        logTitle.control(log, isOpen = false) {}
        check.setOnClickListener { actions.checkServers() }
        root.findViewById<View>(R.id.copy).setOnClickListener { actions.copyReport() }
        clearLog.setOnClickListener { actions.clearLog() }
    }

    private fun fact(id: Int): FactView = root.findViewById(id)

    fun show(diagnostics: Diagnostics) {
        fact(R.id.fact_launcher).show(diagnostics.launcher)
        fact(R.id.fact_android).show(diagnostics.android)
        fact(R.id.fact_device).show(diagnostics.device)
        fact(R.id.fact_processors).show(diagnostics.processors)
        fact(R.id.fact_pages).show(context.getString(R.string.page_kilobytes, diagnostics.pageSize / 1024))
        fact(R.id.fact_space).show(context.size(diagnostics.freeSpace))
        root.findViewById<View>(R.id.page_size).isVisible = !diagnostics.hasUsualPageSize
    }

    fun show(checks: List<ServerCheck>, isRunning: Boolean) {
        check.isEnabled = !isRunning
        servers.removeAllViews()
        for (check in checks) {
            val view = StatusView(context, null)
            view.setPaddingRelative(
                view.paddingStart + view.resources.getDimensionPixelSize(R.dimen.page), view.dp(6),
                view.resources.getDimensionPixelSize(R.dimen.page), view.dp(6),
            )
            val (text, tone) = when (val result = check.result) {
                null -> context.getString(if (isRunning) R.string.server_checking else R.string.server_unknown) to Tone.QUIET
                is Result.Reachable -> context.getString(R.string.server_reachable, result.milliseconds) to Tone.GOOD
                is Result.Unreachable -> context.getString(R.string.server_unreachable) to Tone.BAD
            }
            view.show("${check.host}\n$text", tone, isWorking = isRunning && check.result == null)
            servers.addView(view)
        }
    }

    fun show(log: String) {
        this.log.show(log.trim().ifEmpty { context.getString(R.string.log_empty) })
        if (!logTitle.isOpen) this.log.isVisible = false
        clearLog.isEnabled = log.isNotBlank()
    }
}
