package app.veylcord.launcher

import java.io.File
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json

/** update.json, see docs/launcher.md. */
@Serializable
internal data class Release(
    val format: Int,
    val versionName: String,
    val versionCode: Long,
    val certificateSha256: String,
    /** The Discord version that this release is for. */
    val discord: Version,
    /** The launcher that came with this release. */
    val launcher: Version,
    val files: Map<String, ReleaseFile>,
) {
    @Serializable
    data class Version(val versionName: String, val versionCode: Long)

    companion object {
        const val FORMAT = 1
        const val MODULE = "app-release.apk"
        const val PATCHES = "veylcord.reseam"
        const val LAUNCHER = "veylcord-launcher.apk"
    }
}

@Serializable
internal data class ReleaseFile(val url: String, val size: Long, val sha256: String)

/** Something newer than what the launcher has. */
internal sealed interface Update {
    val versionName: String
    val versionCode: Long

    /** How much there is to download, without Discord. */
    val size: Long

    data class Parts(
        override val versionName: String,
        override val versionCode: Long,
        val discord: DiscordVersion,
        val module: ReleaseFile,
        val patches: ReleaseFile,
    ) : Update {
        override val size get() = module.size + patches.size
    }

    data class Launcher(
        override val versionName: String,
        override val versionCode: Long,
        val file: ReleaseFile,
    ) : Update {
        override val size get() = file.size
    }
}

internal val json = Json { ignoreUnknownKeys = true }

/**
 * Reads update.json, and returns what is newer than [moduleVersion] and [launcherVersion], if anything.
 * A new launcher comes first, as it brings its own Veylcord with it.
 *
 * [certificate] is what the launcher itself is signed with. Only the owner of that key can make updates.
 */
internal fun findUpdate(text: String, moduleVersion: Long, launcherVersion: Long, certificate: String): Update? {
    val release = try {
        json.decodeFromString<Release>(text)
    } catch (e: SerializationException) {
        throw ProblemException(Problem.UPDATE_INVALID, "update.json can't be read", e)
    }
    if (release.format != Release.FORMAT) {
        throw ProblemException(Problem.UPDATE_INVALID, "Unknown format ${release.format}")
    }
    if (!release.certificateSha256.equals(certificate, ignoreCase = true)) {
        throw ProblemException(Problem.UPDATE_INVALID, "The release is signed with another key")
    }
    fun file(name: String) = release.files[name]
        ?: throw ProblemException(Problem.UPDATE_INVALID, "The release doesn't have $name")

    val launcher = release.launcher
    return when {
        launcher.versionCode > launcherVersion ->
            Update.Launcher(launcher.versionName, launcher.versionCode, file(Release.LAUNCHER))

        release.versionCode > moduleVersion -> Update.Parts(
            release.versionName,
            release.versionCode,
            release.discord.run { DiscordVersion(versionName, versionCode) },
            file(Release.MODULE),
            file(Release.PATCHES),
        )

        else -> null
    }
}

/** Gets update.json of the latest release of [repository]. Returns null if there is no release yet. */
internal fun Opener.fetchRelease(repository: String): String? =
    getIfThere("https://github.com/$repository/releases/latest/download/update.json") { input ->
        val bytes = input.readAtMost(MAX_METADATA_BYTES)
            ?: throw ProblemException(Problem.UPDATE_INVALID, "update.json is too large")
        bytes.decodeToString()
    }

/** Downloads [file] to [target], and deletes it again if it isn't exactly what the release describes. */
internal fun Opener.download(file: ReleaseFile, target: File, onProgress: (Long) -> Unit) {
    try {
        get(file.url) { input ->
            target.outputStream().use { output ->
                val digest = input.copyExactly(file.size, output::write, onProgress)
                if (!digest.equals(file.sha256, ignoreCase = true)) {
                    throw ProblemException(Problem.UPDATE_INVALID, "The digest is wrong")
                }
            }
        }
    } catch (e: Exception) {
        target.delete()
        throw e
    }
}

/** Makes sure that [apk] is [packageName] in version [versionCode], signed with the launcher's own key. */
internal fun checkUpdate(apk: File, packageName: String, versionCode: Long, certificate: String) {
    val info = try {
        readApkInfo(apk)
    } catch (e: ProblemException) {
        throw ProblemException(Problem.UPDATE_INVALID, e.message, e)
    }
    if (info.packageName != packageName || info.versionCode != versionCode) {
        throw ProblemException(Problem.UPDATE_INVALID, "The APK is ${info.packageName} ${info.versionCode}")
    }
    if (verifiedSigners(apk) != setOf(certificate)) {
        throw ProblemException(Problem.UPDATE_INVALID, "The APK is signed with another key")
    }
}

private const val MAX_METADATA_BYTES = 64 * 1024
