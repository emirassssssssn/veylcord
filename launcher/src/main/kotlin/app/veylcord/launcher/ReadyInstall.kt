package app.veylcord.launcher

import java.io.File
import java.time.Instant
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * A modded Discord that is ready to be installed.
 *
 * It stays on disk until Android has installed it. The old Discord may be gone already if the launcher
 * gets closed in between, and the user would be left without any.
 */
@Serializable
internal data class ReadyInstall(
    val versionName: String,
    val versionCode: Long,
    val moduleVersionName: String,
    /** File names, as the directory could move. */
    val apks: List<String>,
) {
    /**
     * Whether this became [installed] after [savedAt]. Android's answer doesn't arrive if the launcher was closed, or
     * has stopped waiting for it.
     */
    fun isIn(installed: Installed?, savedAt: Instant): Boolean {
        val updatedAt = installed?.app?.updatedAt ?: return false
        return installed.ours && installed.discord.code == versionCode &&
            installed.module?.versionName.orEmpty() == moduleVersionName && updatedAt > savedAt
    }
}

internal class ReadyStore(private val directory: File) {
    private val metadata = File(directory, "ready.json")

    fun load(): ReadyInstall? {
        if (!metadata.isFile) return null
        val ready = runCatching { Json.decodeFromString<ReadyInstall>(metadata.readText()) }.getOrNull()
        return ready?.takeIf { files(it).all(File::isFile) }
    }

    val savedAt: Instant get() = Instant.ofEpochMilli(metadata.lastModified())

    fun files(ready: ReadyInstall): List<File> = ready.apks.map { File(directory, it) }

    /** An empty directory for new files, which are ready after [save]. */
    fun prepare(): File {
        clear()
        directory.mkdirs()
        return directory
    }

    fun save(ready: ReadyInstall) {
        metadata.writeText(Json.encodeToString(ready))
    }

    fun clear() {
        metadata.delete()
        directory.deleteRecursively()
    }
}
