package app.veylcord.launcher.ui

import app.veylcord.launcher.R
import app.veylcord.launcher.Situation
import app.veylcord.launcher.Update
import app.veylcord.launcher.VEYLCORD_PACKAGE
import app.veylcord.launcher.readDiagnostics
import app.veylcord.launcher.reportOf

/** A screen from which the user can install, open and remove Veylcord. Asks them first where that matters. */
internal abstract class AppActivity : ScreenActivity() {
    /** Starts what the main button promises, after the questions that the user wants to be asked. */
    fun install() {
        val state = model.state.value
        when {
            state.isBusy -> Unit
            // Its button says everything, and nothing has to be downloaded.
            state.ready != null -> start(model::installReady)
            state.situation == Situation.INSTALLED && model.preferences.confirmReinstall -> show(
                Sheet(this, R.string.reinstall_title, reinstallText(this, state))
                    .action(R.string.action_reinstall, Sheet.Style.PRIMARY, ::update)
                    .action(R.string.action_cancel),
            )
            else -> update()
        }
    }

    /** Installs the newest version, even if files of an older one are prepared. */
    fun update() {
        val state = model.state.value
        val needsDownload = state.update is Update.Parts || !state.hasDiscord
        onAnyNetwork(needsDownload) { start(model::install) }
    }

    fun updateLauncher() = onAnyNetwork(needsDownload = true) { start(model::updateLauncher) }

    private fun onAnyNetwork(needsDownload: Boolean, action: () -> Unit) {
        if (!needsDownload || !model.preferences.askOnMobileData || !model.isMetered) return action()
        show(
            Sheet(this, R.string.mobile_data_title, getString(R.string.mobile_data_body))
                .action(R.string.action_download, Sheet.Style.PRIMARY, action)
                .action(R.string.action_cancel),
        )
    }

    /** Runs [action], and shows how it goes. */
    internal fun start(action: () -> Unit) {
        action()
        if (model.state.value.run != null) open(InstallActivity::class.java)
    }

    fun openApp() {
        packageManager.getLaunchIntentForPackage(VEYLCORD_PACKAGE)?.let(::startActivity)
    }

    fun discardReady() = show(
        Sheet(this, R.string.discard_title, getString(R.string.discard_body))
            .action(R.string.action_clear, Sheet.Style.DANGER, model::discardReady)
            .action(R.string.action_cancel),
    )

    fun remove() = show(
        Sheet(this, R.string.remove_title, getString(R.string.remove_body))
            .action(R.string.action_remove, Sheet.Style.DANGER, model::uninstall)
            .action(R.string.action_cancel),
    )

    /** For someone who helps. What the launcher did before the problem matters as much as the problem. */
    fun copyFailure() {
        val report = reportOf(readDiagnostics(this), model.state.value, emptyList(), model.journal.read())
        copy(getString(R.string.app_name), report)
    }
}
