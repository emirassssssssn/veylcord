package app.veylcord.launcher

import app.reseam.sdk.Compatibility
import app.reseam.sdk.InspectRequest
import app.reseam.sdk.LogLevel
import app.reseam.sdk.OptionValue
import app.reseam.sdk.PatchArtifact
import app.reseam.sdk.PatchOutput
import app.reseam.sdk.PatchPhase
import app.reseam.sdk.PatchRequest
import app.reseam.sdk.PatchSelection
import app.reseam.sdk.PatchStatus
import app.reseam.sdk.Problem as EngineProblem
import app.reseam.sdk.RunEvent
import app.reseam.sdk.SdkError
import app.reseam.sdk.Trust
import app.reseam.sdk.abiNamed
import app.reseam.sdk.inspect
import java.io.File

/** Reads which Discord version [patches] are for. Fails if they aren't signed with [publicKey]. */
internal fun readTarget(patches: File, publicKey: String): DiscordVersion = engine {
    val found = inspect(
        InspectRequest(
            splitPaths = emptyList(),
            bundlePaths = listOf(patches.path),
            deviceAbis = emptyList(),
            trust = Trust(listOf(publicKey)),
        ),
    )
    val bundle = found.bundles.single()
    bundle.problem?.let { throw SdkError(it, "The patches can't be read") }
    if (!bundle.trusted) throw ProblemException(Problem.UPDATE_INVALID, "The patches are signed with another key")

    val versions = found.patches.map { patch ->
        val discord = (patch.spec.compatibility as Compatibility.Packages).packages.single()
        check(discord.`package` == Discord.PACKAGE) { "The patches are for ${discord.`package`}" }
        DiscordVersion(discord.versions.single(), discord.versionCodes.single().toLong())
    }
    versions.distinct().single()
}

/**
 * Makes a Discord with Veylcord out of [discord], its original APKs with the base APK first, and signs it with [key].
 * Leaves out what a phone with [abis] doesn't need. [onProgress] gets how much is done, from 0 to 1.
 * The results are in [output]. Can't be interrupted.
 */
internal fun patch(
    discord: List<File>,
    parts: Parts,
    key: SigningKey,
    abis: List<String>,
    output: File,
    onProgress: (Float) -> Unit,
): List<File> {
    val log = mutableListOf<String>()
    val request = PatchRequest(
        apkPath = discord.first().path,
        splitPaths = discord.drop(1).map { it.path },
        bundlePaths = listOf(parts.patches.path),
        trust = Trust(listOf(parts.publicKey)),
        // The rest of the options, such as the package name, have the right values by default.
        selection = PatchSelection(
            enable = emptyList(),
            disable = emptyList(),
            options = mapOf(MODULE_PATCH to mapOf("module" to OptionValue.Path(parts.module.path))),
        ),
        output = PatchOutput.SplitDir(output.path),
        deviceAbis = abis.mapNotNull(::abiNamed),
        signing = key.identity(),
    )

    try {
        return engine {
            val outcome = app.reseam.sdk.patch(request) { event ->
                when (event) {
                    is RunEvent.PhaseStarted -> onProgress(event.phase.ordinal.toFloat() / PatchPhase.entries.size)
                    is RunEvent.PatchLog -> if (event.field0.level != LogLevel.DEBUG) log += event.field0.message
                    is RunEvent.PatchFinished -> log += "${event.patch.id}: ${event.status.text}"
                    else -> Unit
                }
            }
            // Patches for other versions are left out without an error.
            val left = outcome.results.filter { it.status != PatchStatus.Applied }
            check(outcome.results.isNotEmpty() && left.isEmpty()) { "Not applied: ${left.map { it.patch.id }}" }

            val directory = File((outcome.output as PatchArtifact.SplitDir).path)
            directory.listFiles().orEmpty().filter { it.extension == "apk" }
                .sortedBy { it.name != "base.apk" }
                .also { check(it.firstOrNull()?.name == "base.apk") { "There is no base APK" } }
        }
    } catch (e: ProblemException) {
        throw ProblemException(e.problem, (log + e.message).joinToString("\n"), e.cause)
    }
}

private val PatchStatus.text: String
    get() = when (this) {
        PatchStatus.Applied -> "applied"
        is PatchStatus.Skipped -> "skipped, $reason"
        is PatchStatus.Unmountable -> "left out, $reason"
        is PatchStatus.Failed -> "failed, $reason"
    }

private fun <T> engine(block: () -> T): T = try {
    block()
} catch (e: ProblemException) {
    throw e
} catch (e: SdkError) {
    val problem = when (e.problem) {
        is EngineProblem.EngineTooOld -> Problem.LAUNCHER_TOO_OLD
        is EngineProblem.UntrustedBundle, is EngineProblem.UnreadableBundle -> Problem.UPDATE_INVALID
        else -> Problem.PATCH_FAILED
    }
    throw ProblemException(problem, e.message, e)
} catch (e: Exception) {
    throw ProblemException(Problem.PATCH_FAILED, e.message, e)
}

/** The patch that puts Veylcord in, from VeylcordPatch.kt. */
private const val MODULE_PATCH = "veylcord/app.veylcord.patches.discord.veylcord"
