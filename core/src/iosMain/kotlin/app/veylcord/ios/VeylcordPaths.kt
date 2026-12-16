@file:OptIn(kotlinx.cinterop.ExperimentalForeignApi::class)

package app.veylcord.ios

import app.veylcord.plugins.PluginPaths
import app.veylcord.plugins.repos.RepoStore
import app.veylcord.plugins.repos.SourcesStore
import kotlinx.cinterop.ByteVar
import kotlinx.cinterop.CPointer
import kotlinx.cinterop.toKString
import okio.FileSystem
import okio.Path.Companion.toPath
import platform.Foundation.NSDocumentDirectory
import platform.Foundation.NSFileManager
import platform.Foundation.NSURL
import platform.Foundation.NSUserDomainMask

internal val pluginPaths: PluginPaths by lazy {
    val veylcordDir = veylcordDirectory()
    val paths = PluginPaths(FileSystem.SYSTEM, veylcordDir, rootOverride = veylcordDir / "plugins")
    RepoStore.ensureLoaded(paths)
    SourcesStore.ensureLoaded(paths)
    paths
}

private fun veylcordDirectory() = run {
    val documents = (NSFileManager.defaultManager
        .URLsForDirectory(NSDocumentDirectory, NSUserDomainMask)
        .lastOrNull() as? NSURL)?.path ?: error("No Documents directory available")
    "$documents/veylcord".toPath()
}

internal fun pluginPath(url: CPointer<ByteVar>?, label: String): String {
    pluginPaths
    return url?.toKString() ?: error("missing $label")
}
