package app.veylcord.launcher

import java.io.File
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
)

internal class ReadyStore(private val directory: File) {
    private val metadata = File(directory, "ready.json")

    fun load(): ReadyInstall? {
        if (!metadata.isFile) return null
        val ready = runCatching { Json.decodeFromString<ReadyInstall>(metadata.readText()) }.getOrNull()
        return ready?.takeIf { files(it).all(File::isFile) }
    }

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
