package app.veylcord.launcher.ui

import android.content.Context
import android.view.View
import android.widget.Button
import android.widget.TextView
import app.veylcord.launcher.BuildConfig
import app.veylcord.launcher.Check
import app.veylcord.launcher.R
import app.veylcord.launcher.Run
import app.veylcord.launcher.Situation
import app.veylcord.launcher.State
import app.veylcord.launcher.Task
import app.veylcord.launcher.Update

/** The first screen: what is installed, what there is, and the one thing to do about it. */
internal class HomeScreen(private val root: View, private val actions: Actions, hasUsualPageSize: Boolean) {
    interface Actions {
        /** Installs, updates, installs again, or goes on, as the state needs it. */
        fun install()
        fun updateLauncher()
        fun discardReady()
        fun openRun()
        fun openApp()
        fun openUpdates()
        fun openDetails()
        fun openSettings()
        fun remove()
        fun showQuestion()
        fun cancel()
        fun copyFailure()
        fun closeNotice()
    }

    private class Offer(val text: Int, val run: () -> Unit)

    private val context = root.context
    private val mark: MarkView = root.findViewById(R.id.mark)
    private val amount: TextView = root.findViewById(R.id.amount)
    private val headline: TextView = root.findViewById(R.id.headline)
    private val summary: TextView = root.findViewById(R.id.summary)
    private val progress: ProgressLine = root.findViewById(R.id.progress)
    private val status: StatusView = root.findViewById(R.id.status)
    private val notice: View = root.findViewById(R.id.notice)
    private val noticeTitle: StatusView = root.findViewById(R.id.notice_title)
    private val noticeBody: TextView = root.findViewById(R.id.notice_body)
    private val noticeAction: Button = root.findViewById(R.id.notice_action)
    private val versions: VersionTable = root.findViewById(R.id.versions)
    private val facts: View = root.findViewById(R.id.facts)
    private val factsLine: View = root.findViewById(R.id.actions_line)
    private val updated: FactView = root.findViewById(R.id.updated)
    private val size: FactView = root.findViewById(R.id.size)
    private val updates: RowView = root.findViewById(R.id.updates)
    private val details: RowView = root.findViewById(R.id.details)
    private val keep: RowView = root.findViewById(R.id.keep)
    private val remove: RowView = root.findViewById(R.id.remove)
    private val badge: View = root.findViewById(R.id.badge)
    private val dock: View = root.findViewById(R.id.dock)
    private val main: Button = root.findViewById(R.id.main)
    private val second: Button = root.findViewById(R.id.second)

    init {
        root.findViewById<View>(R.id.open_updates).setOnClickListener { actions.openUpdates() }
        root.findViewById<View>(R.id.open_settings).setOnClickListener { actions.openSettings() }
        root.findViewById<View>(R.id.notice_close).setOnClickListener { actions.closeNotice() }
        root.findViewById<View>(R.id.page_size).isVisible = !hasUsualPageSize
        updates.setOnClickListener { actions.openUpdates() }
        details.setOnClickListener { actions.openDetails() }
        keep.setOnClickListener { actions.install() }
        remove.setOnClickListener { actions.remove() }
        remove.paint(R.color.bad)
    }

    fun show(state: State, canUpdate: Boolean) {
        val run = state.run?.takeIf { it.isRunning }
        // A new launcher comes first, as it brings its own Veylcord with it. Prepared files don't need it anymore.
        val launcher = (state.update as? Update.Launcher)?.takeIf { state.ready == null }
        showHero(state, run, launcher)
        val (text, tone) = checkText(context, state.check, canUpdate)
        status.show(text, tone, isWorking = state.check.isRunning)
        // Nobody needs to know that during an installation.
        status.isVisible = run == null
        showNotice(state)

        versions.isVisible = state.target != null
        versions.show(versionsOf(context, state))
        val app = state.installed?.app
        facts.isVisible = app != null
        factsLine.isVisible = app != null
        updated.show(app?.let { context.dateTime(it.updatedAt) })
        size.show(app?.let { context.size(it.bytes) })

        badge.isVisible = hasUpdate(state)
        updates.show(updatesText(state, canUpdate))
        remove.isVisible = state.installed != null
        remove.isEnabled = !state.isBusy
        showButtons(state, run, launcher)
    }

    private fun showHero(state: State, run: Run?, launcher: Update.Launcher?) {
        mark.show(run?.blades ?: if (state.installed != null) MarkView.FULL else MarkView.EMPTY)
        progress.isVisible = run != null || state.task != null
        progress.show(run?.measure?.fraction)
        amount.change(run?.measure?.let(context::describe).orEmpty())
        val (title, body) = when {
            run != null -> context.getString(run.stage.headline) to context.describeWork(run)

            state.task == Task.REMOVING ->
                context.getString(R.string.removing) to context.getString(R.string.operation_asking_to_remove)

            state.task == Task.CLEARING -> context.getString(R.string.clearing) to null

            launcher != null -> context.getString(R.string.home_launcher, launcher.versionName) to
                context.getString(R.string.home_launcher_body)

            else -> describe(state)
        }
        headline.show(title)
        summary.show(body)
    }

    private fun describe(state: State): Pair<String, String?> = when (state.situation) {
        Situation.LOADING, Situation.WORKING -> context.getString(R.string.home_loading) to null

        Situation.NOT_INSTALLED -> context.getString(R.string.home_not_installed) to
            context.getString(R.string.home_not_installed_body)

        Situation.INTERRUPTED -> context.getString(R.string.home_interrupted) to
            context.getString(R.string.home_interrupted_body, context.size(state.partialBytes))

        Situation.READY -> context.getString(R.string.home_ready) to context.getString(R.string.home_ready_body)

        Situation.NEEDS_REMOVAL -> context.getString(R.string.home_needs_removal) to
            context.getString(R.string.home_needs_removal_body)

        Situation.OUTDATED -> context.getString(R.string.home_outdated) to outdatedText(context, state)

        Situation.INSTALLED -> context.getString(R.string.home_installed) to
            context.getString(R.string.home_installed_body)
    }

    /** Problems have a screen of their own while they are new. Here they only stay in sight. */
    private fun showNotice(state: State) {
        val run = state.run?.takeIf { !it.isRunning && it.failure != null }
        val failure = run?.failure ?: state.failure
        notice.isVisible = failure != null
        if (failure == null) return
        val isDeclined = run?.status == Run.Status.STOPPED
        noticeTitle.show(
            context.getString(
                when {
                    isDeclined -> R.string.not_confirmed
                    run != null -> R.string.failed
                    else -> R.string.failed_task
                },
            ),
            if (isDeclined) Tone.WARNING else Tone.BAD,
        )
        noticeBody.show(context.getString(failure.problem.message))
        noticeAction.setText(if (run != null) R.string.action_show else R.string.action_copy_details)
        noticeAction.setOnClickListener { if (run != null) actions.openRun() else actions.copyFailure() }
    }

    private fun updatesText(state: State, canUpdate: Boolean): String? {
        val notes = state.news.notes
        val update = state.update
        return when {
            !canUpdate -> null
            update != null -> context.getString(R.string.updates_available, update.versionName)
            notes != null -> context.getString(R.string.updates_notes, notes.name)
            else -> context.getString(R.string.updates_body)
        }
    }

    private fun showButtons(state: State, run: Run?, launcher: Update.Launcher?) {
        val open = Offer(R.string.action_open, actions::openApp).takeIf { state.installed != null }
        val discard = Offer(R.string.action_discard, actions::discardReady)
        fun install(text: Int) = Offer(text, actions::install)
        val usual = when (state.situation) {
            Situation.LOADING, Situation.WORKING -> null
            Situation.NOT_INSTALLED, Situation.READY -> R.string.action_install
            Situation.INTERRUPTED -> R.string.action_resume
            Situation.NEEDS_REMOVAL -> R.string.action_remove_and_install
            Situation.OUTDATED -> R.string.action_update
            Situation.INSTALLED -> R.string.action_reinstall
        }
        val (first, other) = when {
            run != null -> Offer(R.string.action_show_run, actions::openRun) to null

            state.task == Task.REMOVING -> Offer(R.string.action_show_question, actions::showQuestion) to
                Offer(R.string.action_cancel, actions::cancel)

            launcher != null ->
                Offer(R.string.action_update_launcher, actions::updateLauncher) to (open ?: usual?.let(::install))

            else -> usual?.let(::install) to if (state.ready != null) discard else open
        }
        // If the new launcher can't be installed, this one still has to do its work.
        keep.isVisible = launcher != null && open != null && usual != null && !state.isBusy
        if (usual != null) keep.title = context.getString(usual)
        dock.isVisible = first != null
        main.offer(first, isEnabled = state.task != Task.CLEARING)
        second.offer(other, isEnabled = state.task != Task.CLEARING)
    }

    private fun Button.offer(offer: Offer?, isEnabled: Boolean) {
        isVisible = offer != null
        this.isEnabled = isEnabled
        if (offer == null) return
        show(context.getString(offer.text))
        setOnClickListener { offer.run() }
    }
}

internal fun hasUpdate(state: State) = state.update != null || state.situation == Situation.OUTDATED

/** What an update brings, and whether the user stays signed in. */
internal fun outdatedText(context: Context, state: State): String = state.target!!.run {
    val text = if (state.installed?.ours == false) R.string.home_outdated_body_foreign else R.string.home_outdated_body
    context.getString(text, moduleName, discord.label)
}

/** What it means to install the same version again. */
internal fun reinstallText(context: Context, state: State): String = context.getString(
    if (state.installed?.ours == false) R.string.reinstall_body_foreign else R.string.reinstall_body,
)

/** How the search for updates went, in one line. */
internal fun checkText(context: Context, check: Check, canUpdate: Boolean): Pair<String, Tone> {
    val at = check.at
    return when {
        !canUpdate -> context.getString(R.string.check_impossible) to Tone.QUIET
        check.isRunning -> context.getString(R.string.check_running) to Tone.ACCENT
        check.failure != null -> context.getString(R.string.check_failed) to Tone.WARNING
        check.hasRelease == false -> context.getString(R.string.check_no_release) to Tone.INFO
        at == null -> context.getString(R.string.check_never) to Tone.QUIET
        else -> context.getString(R.string.check_at, context.ago(at)) to Tone.GOOD
    }
}

internal fun versionsOf(context: Context, state: State): List<VersionTable.Entry> {
    val target = state.target ?: return emptyList()
    val installed = state.installed
    val launcher = state.update as? Update.Launcher
    val own = BuildConfig.VERSION_NAME
    return listOf(
        VersionTable.Entry(
            R.string.veylcord,
            installed?.let { it.module?.versionName ?: context.getString(R.string.version_unknown) },
            target.moduleName,
            installed != null && (installed.module?.versionCode ?: 0) < target.moduleCode,
        ),
        VersionTable.Entry(
            R.string.discord,
            installed?.discord?.label,
            target.discord.label,
            installed != null && installed.discord.code < target.discord.code,
        ),
        // Without a look at the server, nobody knows whether there is a newer launcher.
        VersionTable.Entry(
            R.string.launcher,
            own,
            launcher?.versionName ?: own.takeIf { state.check.hasRelease == true },
            launcher != null,
        ),
    )
}
