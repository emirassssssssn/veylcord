package app.veylcord.launcher

import java.time.Instant

/** A modded Discord that the launcher can make. */
internal data class Offer(val discord: DiscordVersion, val moduleName: String, val moduleCode: Long)

/** Everything that the screens show. */
internal data class State(
    val installed: Installed? = null,
    /** What the launcher can make without an update. Null until the first look. */
    val offer: Offer? = null,
    val ready: ReadyInstall? = null,
    val update: Update? = null,
    val check: Check = Check(),
    val news: News = News(),
    /** The installation that runs, or the last one until the user leaves it. */
    val run: Run? = null,
    val task: Task? = null,
    /** What went wrong with the last [task]. */
    val failure: Failure? = null,
    /** How much space the kept downloads take. */
    val downloadedBytes: Long = 0,
    /** How much of it belongs to a download that was interrupted. */
    val partialBytes: Long = 0,
    /** Whether Discord doesn't have to be downloaded for [target]. */
    val hasDiscord: Boolean = false,
) {
    /** What the main button installs. An update is only downloaded after that. */
    val target: Offer?
        get() = (update as? Update.Parts)?.run { Offer(discord, versionName, versionCode) } ?: offer

    val isBusy: Boolean get() = task != null || run?.isRunning == true

    /** Whether [run] got as far as [ready]. Files that were there before it could be of another version. */
    val isPrepared: Boolean
        get() = ready != null && (run == null || run.stage >= Stage.BUILDING && run.kind != Run.Kind.LAUNCHER)

    /** Whether Android would refuse [ready] as an update of what is installed. */
    val needsRemoval: Boolean
        get() = ready != null && installed != null && (!installed.ours || installed.discord.code > ready.versionCode)

    val situation: Situation
        get() {
            val target = target
            return when {
                run?.isRunning == true -> Situation.WORKING
                target == null -> Situation.LOADING
                ready != null -> if (needsRemoval) Situation.NEEDS_REMOVAL else Situation.READY
                installed == null -> if (partialBytes > 0) Situation.INTERRUPTED else Situation.NOT_INSTALLED
                hasNewer(installed, target) -> Situation.OUTDATED
                else -> Situation.INSTALLED
            }
        }
}

private fun hasNewer(installed: Installed, target: Offer) =
    installed.discord.code < target.discord.code || (installed.module?.versionCode ?: 0) < target.moduleCode

/** What the home screen is about, and so what its main button does. */
internal enum class Situation {
    LOADING,
    WORKING,
    NOT_INSTALLED,

    /** Same, but a part of Discord is downloaded already. */
    INTERRUPTED,

    /** A modded Discord waits to be installed. */
    READY,

    /** Same, but the installed one has to go first. */
    NEEDS_REMOVAL,

    /** There is a newer Discord or a newer Veylcord. */
    OUTDATED,
    INSTALLED,
}

/** Work that doesn't need a screen of its own. */
internal enum class Task { REMOVING, CLEARING }

/** The search for updates. */
internal data class Check(
    val isRunning: Boolean = false,
    /** When it last worked. */
    val at: Instant? = null,
    val failure: Failure? = null,
    /** False if nothing was released yet, and null before the first look. */
    val hasRelease: Boolean? = null,
)

/** What is written about the latest release. */
internal data class News(
    val isLoading: Boolean = false,
    val notes: Notes? = null,
    /** Veylcord's latest changes, the newest first. */
    val changes: List<Change> = emptyList(),
    val hasFailed: Boolean = false,
)

internal data class Failure(val problem: Problem, val details: String)
