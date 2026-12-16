package app.veylcord.launcher

import java.time.Instant

/**
 * One installation, from the button to the installed app.
 *
 * Everything in it has really happened: a stage only counts as done once the launcher has moved on from it,
 * and the numbers are what was counted. What isn't known is null.
 */
internal data class Run(
    val kind: Kind,
    val startedAt: Instant,
    val stage: Stage = kind.stages.first(),
    val operation: Operation = Operation.Starting,
    /** How far [stage] is. */
    val measure: Measure? = null,
    /** The numbers of the download, which stay after it. Null if nothing was downloaded. */
    val transfer: Transfer? = null,
    /** Stages with nothing to do, such as a download of files that are already there. */
    val skipped: Set<Stage> = emptySet(),
    val status: Status = Status.RUNNING,
    val failure: Failure? = null,
    /** The user canceled it, but what it's doing hasn't come to an end yet. */
    val isStopping: Boolean = false,
) {
    enum class Kind(val stages: List<Stage>) {
        /** Downloads Discord, and adds Veylcord to it. */
        DOWNLOAD(Stage.entries),

        /** Does the same with files that the user chose. */
        FILES(Stage.entries - Stage.CONNECTING - Stage.DOWNLOADING),

        /** Installs what an earlier run has prepared. */
        READY(listOf(Stage.BUILDING, Stage.CONFIRMING, Stage.COMPLETED)),

        /** Replaces the launcher with a newer one. */
        LAUNCHER(Stage.entries),
    }

    enum class Status {
        RUNNING,

        /** The user stopped it. */
        STOPPED,
        FAILED,

        /** Everything is prepared, but the user has to decide about the installed one first. */
        NEEDS_REMOVAL,
        DONE,
    }

    val isRunning get() = status == Status.RUNNING

    /** The patch engine can't stop halfway. */
    val canCancel get() = isRunning && !isStopping && operation != Operation.Patching

    fun progressOf(stage: Stage): StageProgress {
        val difference = stage.compareTo(this.stage)
        return when {
            stage in skipped -> StageProgress.SKIPPED
            difference < 0 || status == Status.DONE -> StageProgress.DONE
            difference > 0 -> StageProgress.PENDING
            else -> when (status) {
                Status.FAILED -> StageProgress.FAILED
                Status.STOPPED -> StageProgress.STOPPED
                else -> StageProgress.CURRENT
            }
        }
    }

    /** What is known about the files themselves. */
    val verification: Verification
        get() = when {
            kind == Kind.READY || stage > Stage.VERIFYING -> Verification.PASSED
            status == Status.FAILED && failure?.problem in REFUSED -> Verification.REFUSED
            stage == Stage.VERIFYING && isRunning -> Verification.RUNNING
            else -> Verification.PENDING
        }

    /**
     * The mark has four blades, one for each part of the work that takes time.
     * Returns how full each is, or null for the current one if that isn't known.
     */
    val blades: List<Float?>
        get() = BLADES.map { stages ->
            val last = stages.last()
            when {
                status == Status.DONE || stage > last -> 1f
                stage !in stages -> 0f
                else -> measure?.fraction ?: if (isRunning) null else 0f
            }
        }

    private companion object {
        val BLADES = listOf(
            listOf(Stage.PREPARING, Stage.CONNECTING, Stage.DOWNLOADING),
            listOf(Stage.VERIFYING),
            listOf(Stage.BUILDING),
            listOf(Stage.CONFIRMING, Stage.COMPLETED),
        )
        val REFUSED = setOf(Problem.DOWNLOAD_INVALID, Problem.UPDATE_INVALID, Problem.NOT_OFFICIAL)
    }
}

/** The parts of an installation, in their order. */
internal enum class Stage { PREPARING, CONNECTING, DOWNLOADING, VERIFYING, BUILDING, CONFIRMING, COMPLETED }

internal enum class StageProgress { PENDING, CURRENT, DONE, SKIPPED, STOPPED, FAILED }

internal enum class Verification { PENDING, RUNNING, PASSED, REFUSED }

/** What the launcher is doing right now. */
internal sealed interface Operation {
    data object Starting : Operation

    /** Files of an earlier download are still there. */
    data class CheckingKept(val file: String) : Operation
    data class Connecting(val host: String) : Operation
    data object Receiving : Operation

    /** The connection broke, and there is a pause before the next try. */
    data class Retrying(val host: String, val attempt: Int, val attempts: Int) : Operation
    data class Verifying(val file: String) : Operation
    data object ReadingFiles : Operation
    data object Patching : Operation
    data object HandingOver : Operation

    /** Android has the files, and looks at them itself. */
    data object Waiting : Operation

    /** Android asks the user. */
    data object AskingToInstall : Operation
    data object AskingToRemove : Operation
}

/** How much of something is done. */
internal sealed interface Measure {
    /** From 0 to 1. */
    val fraction: Float

    data class Part(val done: Long, val total: Long) : Measure {
        override val fraction get() = if (total <= 0) 0f else (done.toFloat() / total).coerceIn(0f, 1f)
    }

    /** For steps that take differently long, so that a percentage would promise too much. */
    data class Steps(
        val done: Int,
        val total: Int,
        /** How much of the current step is done, from 0 to 1. */
        val within: Float = 0f,
    ) : Measure {
        override val fraction get() = if (total <= 0) 0f else ((done + within) / total).coerceIn(0f, 1f)
    }
}

/** The numbers of a download. */
internal data class Transfer(
    val file: String,
    val number: Int,
    val count: Int,
    /** Where the file comes from. Only the host, as servers can pass on to addresses that are only for this phone. */
    val host: String,
    /** Of all files together, with what an earlier try left. */
    val bytes: Long,
    /** Null if a server doesn't say how large its file is. */
    val total: Long?,
    /** In bytes per second, or null as long as there isn't enough to tell. */
    val speed: Long? = null,
) {
    val measure: Measure? get() = total?.let { Measure.Part(bytes, it) }

    val remainingSeconds: Long?
        get() {
            if (total == null || speed == null || speed <= 0) return null
            return ((total - bytes).coerceAtLeast(0) + speed - 1) / speed
        }
}

/** Measures the speed over the last few seconds, so that it's neither nervous nor out of date. */
internal class SpeedMeter(private val now: () -> Long) {
    private val samples = ArrayDeque<Pair<Long, Long>>()

    /** Takes how many bytes there are so far, and returns the speed in bytes per second. */
    fun add(bytes: Long): Long? {
        val time = now()
        // After a new start, the old numbers mean nothing.
        if (samples.isNotEmpty() && bytes < samples.last().second) samples.clear()
        samples += time to bytes
        // One sample from before the window stays, as the start of it.
        while (samples.size > 2 && time - samples[1].first >= WINDOW) samples.removeFirst()

        val (firstTime, firstBytes) = samples.first()
        val elapsed = time - firstTime
        if (elapsed < SHORTEST) return null
        return (bytes - firstBytes) * 1000 / elapsed
    }

    fun reset() = samples.clear()

    private companion object {
        const val WINDOW = 4_000L
        const val SHORTEST = 1_000L
    }
}
