package app.veylcord.launcher.ui

import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import app.veylcord.launcher.Change
import app.veylcord.launcher.News
import app.veylcord.launcher.Notes
import app.veylcord.launcher.R
import app.veylcord.launcher.Situation
import app.veylcord.launcher.State
import app.veylcord.launcher.Update

/** What there is to update, and what is new in it. */
internal class UpdatesScreen(root: View, private val actions: Actions, private val canUpdate: Boolean) {
    interface Actions {
        fun leave()
        fun check()
        fun update()
        fun updateLauncher()
        fun openRun()
        fun openChange(url: String)
    }

    private val context = root.context
    private val headline: TextView = root.findViewById(R.id.headline)
    private val summary: TextView = root.findViewById(R.id.summary)
    private val progress: ProgressLine = root.findViewById(R.id.progress)
    private val status: StatusView = root.findViewById(R.id.status)
    private val versions: VersionTable = root.findViewById(R.id.versions)
    private val channel: FactView = root.findViewById(R.id.fact_channel)
    private val size: FactView = root.findViewById(R.id.fact_size)
    private val released: FactView = root.findViewById(R.id.fact_released)
    private val notesTitle: TextView = root.findViewById(R.id.notes_title)
    private val notesNote: TextView = root.findViewById(R.id.notes_note)
    private val notes: LinearLayout = root.findViewById(R.id.notes)
    private val changesTitle: View = root.findViewById(R.id.changes_title)
    private val changes: LinearLayout = root.findViewById(R.id.changes)
    private val dock: View = root.findViewById(R.id.dock)
    private val main: Button = root.findViewById(R.id.main)
    private val second: Button = root.findViewById(R.id.second)

    private var shownNotes: Notes? = null
    private var shownChanges = emptyList<Change>()

    init {
        TopBar(root, actions::leave)
        progress.show(null)
        second.setText(R.string.action_check)
        second.setOnClickListener { actions.check() }
        dock.isVisible = canUpdate
        channel.show(context.getString(R.string.channel_stable).takeIf { canUpdate })
    }

    fun show(state: State) {
        showHero(state)
        versions.isVisible = state.target != null
        versions.show(versionsOf(context, state))
        size.show(sizeOf(state))
        released.show(state.news.notes?.publishedAt?.let(context::date))
        showNotes(state.news)
        showChanges(state.news.changes)
        showButtons(state)
    }

    private fun showHero(state: State) {
        val check = state.check
        val update = state.update
        val (title, body) = when {
            !canUpdate -> R.string.updates_impossible to context.getString(R.string.updates_impossible_body)

            update is Update.Launcher -> R.string.updates_launcher to
                context.getString(R.string.updates_launcher_body, update.versionName)

            hasUpdate(state) -> R.string.home_outdated to outdatedText(context, state)
            check.isRunning -> R.string.updates_checking to null
            check.failure != null -> R.string.check_failed to context.getString(check.failure.problem.message)
            check.hasRelease == false -> R.string.updates_none to context.getString(R.string.updates_none_body)

            // What an earlier check found isn't kept, as it's soon out of date.
            check.hasRelease == null -> R.string.updates_unknown to context.getString(R.string.updates_unknown_body)

            state.installed == null ->
                R.string.home_not_installed to context.getString(R.string.updates_not_installed_body)

            else -> R.string.updates_current to context.getString(R.string.updates_current_body)
        }
        headline.show(context.getString(title))
        summary.show(body)
        progress.isVisible = check.isRunning
        val (text, tone) = checkText(context, check, canUpdate)
        status.show(text, tone, check.isRunning)
        // Otherwise the headline says it already.
        status.isVisible = hasUpdate(state) || title in WITH_STATUS || title == R.string.updates_unknown && check.at != null
    }

    /** What has to be downloaded, as far as that's known before the download. */
    private fun sizeOf(state: State): String? {
        val update = state.update
        val isOutdated = update is Update.Parts || update == null && state.situation == Situation.OUTDATED
        val needsDiscord = isOutdated && !state.hasDiscord
        return when {
            update == null -> if (needsDiscord) context.getString(R.string.size_discord) else null
            needsDiscord -> context.getString(R.string.size_with_discord, context.size(update.size))
            else -> context.size(update.size)
        }
    }

    private fun showNotes(news: News) {
        val release = news.notes
        notesTitle.show(
            if (release == null) context.getString(R.string.notes)
            else context.getString(R.string.notes_title, release.name),
        )
        notesNote.show(
            when {
                release != null && release.groups.isNotEmpty() -> null
                !canUpdate -> context.getString(R.string.notes_none)
                news.isLoading -> context.getString(R.string.notes_loading)
                release != null -> context.getString(R.string.notes_empty)
                news.hasFailed -> context.getString(R.string.notes_failed)
                else -> context.getString(R.string.notes_none)
            },
        )
        if (release == shownNotes) return
        shownNotes = release
        notes.removeAllViews()
        for (group in release?.groups.orEmpty()) {
            context.titleOf(group)?.let { notes.addView(titleView(it, group.kind), fullWidth(top = 16)) }
            for (entry in group.entries) notes.addView(entryView(entry), fullWidth(top = 8))
        }
    }

    private fun titleView(title: String, kind: Notes.Kind) = textView(context, R.style.Text_Row).apply {
        text = title
        if (kind == Notes.Kind.SECURITY) setTextColor(context.getColor(R.color.warning))
    }

    private fun entryView(entry: String) = LinearLayout(context).apply {
        val dash = textView(context, R.style.Text_Body)
        dash.text = "–"
        dash.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        addView(dash, LinearLayout.LayoutParams(dp(18), ViewGroup.LayoutParams.WRAP_CONTENT))
        val text = textView(context, R.style.Text_Body)
        text.text = entry
        addView(text, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    }

    private fun showChanges(list: List<Change>) {
        changesTitle.isVisible = list.isNotEmpty()
        if (list == shownChanges) return
        shownChanges = list
        changes.removeAllViews()
        for (change in list) {
            val row = RowView(context, null)
            row.title = change.title
            row.markExternal()
            row.show(context.getString(R.string.change_details, context.date(change.time), change.author, change.id))
            row.setOnClickListener { actions.openChange(change.url) }
            changes.addView(row, fullWidth())
        }
    }

    private fun fullWidth(top: Int = 0) = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT,
    ).apply { topMargin = notes.dp(top) }

    private fun showButtons(state: State) {
        second.isEnabled = !state.check.isRunning
        val offer = when {
            state.run?.isRunning == true -> R.string.action_show_run to actions::openRun
            state.update is Update.Launcher -> R.string.action_update_launcher to actions::updateLauncher
            hasUpdate(state) -> R.string.action_update to actions::update
            else -> null
        }
        main.isVisible = offer != null
        main.isEnabled = state.task == null
        if (offer == null) return
        main.show(context.getString(offer.first))
        main.setOnClickListener { offer.second() }
    }

    private companion object {
        /** The headlines that don't say when the last look was. */
        val WITH_STATUS = setOf(R.string.updates_current, R.string.home_not_installed)
    }
}
