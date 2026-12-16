package app.veylcord.launcher

import android.app.Activity
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.system.Os
import android.system.OsConstants
import android.text.format.Formatter
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import java.text.DateFormat
import java.util.Date
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class MainActivity : Activity() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var shownChanges = emptyList<Change>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        fitSystemBars()

        onClick(R.id.settings) { startActivity(Intent(this, SettingsActivity::class.java)) }
        onClick(R.id.cancel, model::cancel)
        onClick(R.id.launcher_update_install, model::updateLauncher)
        onClick(R.id.failure_close, model::dismissFailure)
        onClick(R.id.failure_copy, ::copyDetails)
        onClick(R.id.tile_open, ::openVeylcord)
        onClick(R.id.tile_info) {
            open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$VEYLCORD_PACKAGE")), "")
        }
        onClick(R.id.tile_remove, ::confirmRemoval)
        show(R.id.note_page_size, Os.sysconf(OsConstants._SC_PAGESIZE) > USUAL_PAGE_SIZE)

        scope.launch { model.state.collect(::render) }
    }

    override fun onResume() {
        super.onResume()
        model.refresh()
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun render(state: State) {
        val situation = state.situation
        val busy = situation == Situation.WORKING

        text(R.id.current, state.installed.let { installed ->
            if (installed == null) getString(R.string.current_none)
            else getString(R.string.current, installed.discord.name, installed.module?.versionName ?: "?")
        })
        show(R.id.current, situation != Situation.LOADING)
        text(R.id.target, state.target?.run { getString(R.string.target, discord.name, moduleName) }.orEmpty())

        val screen = screen(state, situation)
        text(R.id.body, screen.body)
        show(R.id.body, screen.body.isNotEmpty())
        button(R.id.main, screen.main)
        button(R.id.second, screen.second)

        show(R.id.work, busy)
        state.work?.let(::render)

        val installed = state.installed != null && !busy
        listOf(R.id.tile_open, R.id.tile_info, R.id.tile_remove).forEach { enable(it, installed) }

        show(R.id.failure, state.failure != null)
        text(R.id.failure_body, state.failure?.let { getString(it.problem.message) }.orEmpty())

        val launcher = state.update as? Update.Launcher
        show(R.id.launcher_update, launcher != null && !busy)
        text(R.id.launcher_update_title, launcher?.let { getString(R.string.launcher_update, it.versionName) }.orEmpty())

        render(state.changes)

        // This takes a while, and a phone that sleeps could stop it.
        if (busy) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    private fun render(work: Work) {
        text(R.id.work_title, getString(work.step.title))
        val details = work.download?.let {
            getString(
                R.string.work_download,
                it.file,
                it.files,
                Formatter.formatShortFileSize(this, it.bytes),
                Formatter.formatShortFileSize(this, it.totalBytes),
            )
        }
        text(R.id.work_details, details ?: getString(R.string.work_keep_open))
        findViewById<ProgressBar>(R.id.progress).run {
            isIndeterminate = work.progress == null
            progress = ((work.progress ?: 0f) * max).toInt()
        }
        show(R.id.cancel, work.canCancel)
    }

    private fun render(changes: List<Change>) {
        if (changes == shownChanges) return
        shownChanges = changes
        show(R.id.changes_title, changes.isNotEmpty())
        val list = findViewById<ViewGroup>(R.id.changes)
        list.removeAllViews()
        val dates = DateFormat.getDateInstance(DateFormat.MEDIUM)
        for (change in changes) {
            val row = layoutInflater.inflate(R.layout.item_change, list, false)
            row.findViewById<TextView>(R.id.change_title).text = change.title
            row.findViewById<TextView>(R.id.change_details).text =
                getString(R.string.change_details, change.author, change.id, dates.format(Date.from(change.time)))
            row.setOnClickListener { open(change.url) }
            list.addView(row)
        }
    }

    private class Action(val text: Int, val run: () -> Unit)

    private class Screen(val main: Action? = null, val body: String = "", val second: Action? = null)

    private fun screen(state: State, situation: Situation): Screen = when (situation) {
        Situation.LOADING, Situation.WORKING -> Screen()

        Situation.NOT_INSTALLED ->
            Screen(Action(R.string.action_install, model::install), getString(R.string.body_not_installed))

        Situation.OUTDATED ->
            Screen(Action(R.string.action_update, model::install), getString(R.string.body_outdated))

        Situation.INSTALLED -> Screen(Action(R.string.action_reinstall, model::install))

        Situation.READY -> Screen(
            Action(R.string.action_install, model::installReady),
            getString(R.string.body_ready),
            Action(R.string.action_discard, model::discardReady),
        )

        Situation.NEEDS_REMOVAL -> Screen(
            Action(R.string.action_remove_and_install, model::installReady),
            getString(R.string.body_needs_removal),
            Action(R.string.action_discard, model::discardReady),
        )
    }

    private val Work.Step.title: Int
        get() = when (this) {
            Work.Step.CHECKING -> R.string.step_checking
            Work.Step.UPDATING -> R.string.step_updating
            Work.Step.DOWNLOADING -> R.string.step_downloading
            Work.Step.READING -> R.string.step_reading
            Work.Step.PATCHING -> R.string.step_patching
            Work.Step.REMOVING -> R.string.step_removing
            Work.Step.INSTALLING -> R.string.step_installing
        }

    private fun openVeylcord() {
        packageManager.getLaunchIntentForPackage(VEYLCORD_PACKAGE)?.let(::startActivity)
    }

    private fun confirmRemoval() {
        AlertDialog.Builder(this)
            .setTitle(R.string.remove_title)
            .setMessage(R.string.remove_body)
            .setPositiveButton(R.string.action_remove) { _, _ -> model.uninstall() }
            .setNegativeButton(R.string.action_cancel, null)
            .show()
    }

    private fun copyDetails() {
        val failure = model.state.value.failure ?: return
        val details = "Veylcord Launcher ${BuildConfig.VERSION_NAME}, Android ${Build.VERSION.SDK_INT}, " +
            "${Build.MANUFACTURER} ${Build.MODEL}\n${failure.problem}\n${failure.details}"
        getSystemService(ClipboardManager::class.java)
            .setPrimaryClip(ClipData.newPlainText(getString(R.string.app_name), details))
        // Android 13 and above say so on their own.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            Toast.makeText(this, R.string.details_copied, Toast.LENGTH_SHORT).show()
        }
    }

    private fun button(id: Int, action: Action?) {
        show(id, action != null)
        if (action == null) return
        text(id, getString(action.text))
        onClick(id, action.run)
    }

    private companion object {
        const val USUAL_PAGE_SIZE = 4096
    }
}
