package app.veylcord.xposed.network

import android.app.Activity
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.DialogInterface
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import app.veylcord.reloadApp
import app.veylcord.xposed.network.engine.Consent

/** Native dialogs, as the engine matters most when nobody can log in to see the settings. */
internal object NetworkDialogs {
    private const val REFRESH_MS = 1_000L

    /** Asks whether the engine may help. [onAnswer] isn't called if the dialog goes away without an answer. */
    fun askConsent(activity: Activity, onAnswer: (granted: Boolean) -> Unit): AlertDialog =
        AlertDialog.Builder(activity)
            .setTitle("Discord seems to be blocked here")
            .setMessage(
                """
                Veylcord couldn't reach Discord on this network. It can try to get through by sending the start of each connection in smaller pieces, or with a decoy that only the filter gets to see.

                • This only changes Discord's own connections, inside this app. It isn't a VPN, and other apps aren't affected.
                • Everything stays encrypted. Veylcord doesn't read your traffic.
                • The names of the servers that Discord connects to are looked up at Cloudflare, Google, or AdGuard, unless it's clear that the network gives the right addresses.

                Only turn this on where you're allowed to. You can change it at any time in Settings > Veylcord > Network.
                """.trimIndent()
            )
            .setCancelable(false)
            .setPositiveButton("Turn on") { _, _ -> onAnswer(true) }
            .setNegativeButton("Not now") { _, _ -> onAnswer(false) }
            .show()

    fun askRestart(activity: Activity) {
        AlertDialog.Builder(activity)
            .setTitle("Veylcord found a way to connect")
            .setMessage("Discord has to restart once, so that all of its parts use it.")
            .setPositiveButton("Restart") { _, _ -> reloadApp() }
            .setNegativeButton("Later", null)
            .show()
    }

    fun showDiagnostics(context: Context, controller: NetworkController) {
        val engine = controller.engine
        fun needsConsent() = engine.report().consent != Consent.GRANTED
        fun action() = if (needsConsent()) "Turn on" else "Check again"

        val dialog = AlertDialog.Builder(context)
            .setTitle("Network Diagnostics")
            .setMessage(engine.report().toText())
            .setPositiveButton(action(), null)
            .setNeutralButton(android.R.string.copy, null)
            .setNegativeButton("Close", null)
            .show()

        // Set here rather than on the builder, so they don't close the dialog.
        val button = dialog.getButton(DialogInterface.BUTTON_POSITIVE)
        button.setOnClickListener { if (needsConsent()) controller.turnOn() else engine.recheck() }
        dialog.getButton(DialogInterface.BUTTON_NEUTRAL).setOnClickListener {
            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("Network Diagnostics", engine.report().toText()))
            Toast.makeText(context, "Copied", Toast.LENGTH_SHORT).show()
        }

        val handler = Handler(Looper.getMainLooper())
        val refresh = object : Runnable {
            override fun run() {
                if ((context as? Activity)?.isDestroyed == true) return
                dialog.setMessage(engine.report().toText())
                button.text = action()
                handler.postDelayed(this, REFRESH_MS)
            }
        }
        handler.postDelayed(refresh, REFRESH_MS)
        dialog.setOnDismissListener { handler.removeCallbacks(refresh) }
    }
}
