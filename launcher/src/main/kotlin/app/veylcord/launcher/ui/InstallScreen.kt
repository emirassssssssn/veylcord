package app.veylcord.launcher.ui

import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import app.veylcord.launcher.Operation
import app.veylcord.launcher.R
import app.veylcord.launcher.Run
import app.veylcord.launcher.Run.Status
import app.veylcord.launcher.Stage
import app.veylcord.launcher.State

/** One installation, from the first byte to Android's answer. */
internal class InstallScreen(private val root: View, private val actions: Actions, showDetails: Boolean) {
    interface Actions {
        fun leave()
        fun cancel()
        fun retry()
        fun removeAndInstall()
        fun discardReady()
        fun showQuestion()
        fun openApp()
        fun copyFailure()
        fun rememberDetails(isOpen: Boolean)
    }

    private val context = root.context
    private val mark: MarkView = root.findViewById(R.id.mark)
    private val amount: TextView = root.findViewById(R.id.amount)
    private val headline: TextView = root.findViewById(R.id.headline)
    private val summary: TextView = root.findViewById(R.id.summary)
    private val progress: ProgressLine = root.findViewById(R.id.progress)
    private val numbers: LinearLayout = root.findViewById(R.id.numbers)
    private val received: TextView = root.findViewById(R.id.received)
    private val speed: TextView = root.findViewById(R.id.speed)
    private val remaining: TextView = root.findViewById(R.id.remaining)
    private val stages: StageList = root.findViewById(R.id.stages)
    private val main: Button = root.findViewById(R.id.main)
    private val second: Button = root.findViewById(R.id.second)

    init {
        TopBar(root, actions::leave)
        root.findViewById<ExpandRow>(R.id.expand)
            .control(root.findViewById(R.id.facts), showDetails, actions::rememberDetails)
        fact(R.id.fact_error).paint(R.color.bad)
        if (context.room < NARROW) stackNumbers()
    }

    /** One number below the other, each with its name at the start of the line if there's enough room for it. */
    private fun stackNumbers() {
        numbers.orientation = LinearLayout.VERTICAL
        for (index in 0 until numbers.childCount) {
            val cell = numbers.getChildAt(index) as LinearLayout
            cell.layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
                .apply { if (index > 0) topMargin = cell.dp(8) }
            if (context.room < VERY_NARROW) continue
            cell.orientation = LinearLayout.HORIZONTAL
            val name = cell.getChildAt(1)
            cell.removeView(name)
            cell.addView(name, 0, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            cell.getChildAt(1).layoutParams = LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT)
        }
    }

    private fun fact(id: Int): FactView = root.findViewById(id)

    /** [directory] is where the downloads go. */
    fun show(run: Run, state: State, directory: String) {
        mark.show(run.blades)
        stages.show(run)
        showTexts(run, state)
        showNumbers(run)
        showFacts(run, directory)
        showButtons(run, state)
    }

    private fun showTexts(run: Run, state: State) {
        val (title, body) = when (run.status) {
            Status.RUNNING -> run.stage.headline to context.describeWork(run)

            Status.DONE -> R.string.done_title to state.installed?.run {
                context.getString(R.string.done_body, module?.versionName ?: "?", discord.label)
            }

            Status.NEEDS_REMOVAL ->
                R.string.home_needs_removal to context.getString(R.string.home_needs_removal_body)

            Status.FAILED -> R.string.failed to run.failure?.let { context.getString(it.problem.message) }

            Status.STOPPED -> when {
                run.failure != null -> R.string.not_confirmed to context.getString(R.string.not_confirmed_body)
                // Android may still get an answer to its question.
                state.isPrepared -> R.string.stopped to context.getString(R.string.stopped_prepared)
                state.partialBytes > 0 -> R.string.stopped to
                    context.getString(R.string.stopped_kept, context.size(state.partialBytes))
                else -> R.string.stopped to context.getString(R.string.stopped_body)
            }
        }
        headline.show(context.getString(title))
        summary.show(body)
        // While it runs, the numbers say how far it is. After that, only the result matters.
        amount.change(run.measure?.takeIf { run.isRunning }?.let(context::describe).orEmpty())
    }

    private fun showNumbers(run: Run) {
        progress.isVisible = run.isRunning
        progress.show(run.measure?.fraction)
        val transfer = run.transfer?.takeIf { run.isRunning && run.stage == Stage.DOWNLOADING }
        numbers.isVisible = transfer != null
        if (transfer == null) return
        received.show(transfer.total?.let { context.size(transfer.bytes, it) } ?: context.size(transfer.bytes))
        speed.show(transfer.speed?.let(context::speed) ?: NOTHING)
        remaining.show(transfer.remainingSeconds?.let(context::duration) ?: NOTHING)
    }

    private fun showFacts(run: Run, directory: String) {
        val transfer = run.transfer
        fact(R.id.fact_operation).show(context.getString(run.stage.title))
        fact(R.id.fact_file).show(
            transfer?.run { if (count > 1) context.getString(R.string.file_of, file, number, count) else file },
        )
        fact(R.id.fact_host).show(transfer?.host)
        fact(R.id.fact_received).show(transfer?.let { context.size(it.bytes) })
        fact(R.id.fact_total).show(
            transfer?.let { it.total?.let(context::size) ?: context.getString(R.string.total_unknown) },
        )
        fact(R.id.fact_speed).show(transfer?.speed?.let(context::speed))
        fact(R.id.fact_verification).show(context.getString(run.verification.text))
        fact(R.id.fact_started).show(context.clock(run.startedAt))
        fact(R.id.fact_directory).show(directory.takeIf { run.kind == Run.Kind.DOWNLOAD })
        val details = run.failure?.details
        fact(R.id.fact_error).show(details?.lineSequence()?.firstOrNull { it.isNotBlank() }?.take(LONGEST), details)
    }

    private fun showButtons(run: Run, state: State) = when (run.status) {
        Status.RUNNING -> {
            val isAsking = run.operation == Operation.AskingToInstall || run.operation == Operation.AskingToRemove
            main.offer(R.string.action_show_question.takeIf { isAsking }, actions::showQuestion)
            second.offer(R.string.action_cancel, actions::cancel)
            second.isEnabled = run.canCancel
        }

        Status.DONE -> {
            main.offer(R.string.action_open_app, actions::openApp)
            second.offer(R.string.action_done, actions::leave)
        }

        Status.NEEDS_REMOVAL -> {
            main.offer(R.string.action_remove_and_install, actions::removeAndInstall)
            second.offer(R.string.action_discard, actions::discardReady)
        }

        Status.STOPPED -> {
            val text = when {
                state.isPrepared -> R.string.action_ask_again
                state.partialBytes > 0 -> R.string.action_resume
                else -> R.string.action_retry
            }
            main.offer(text, actions::retry)
            second.offer(R.string.action_home, actions::leave)
        }

        Status.FAILED -> {
            main.offer(R.string.action_retry, actions::retry)
            second.offer(R.string.action_copy_details, actions::copyFailure)
        }
    }

    private fun Button.offer(text: Int?, action: () -> Unit) {
        isVisible = text != null
        isEnabled = true
        if (text != null) show(context.getString(text))
        setOnClickListener { action() }
    }

    private companion object {
        const val NOTHING = "–"
        const val LONGEST = 160

        /** Below this width in dp, the numbers don't fit next to each other. */
        const val NARROW = 350
    }
}
