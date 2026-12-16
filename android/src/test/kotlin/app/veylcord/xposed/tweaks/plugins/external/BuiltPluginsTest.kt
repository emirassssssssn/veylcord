package app.veylcord.xposed.tweaks.plugins.external

import app.veylcord.plugins.API_DEPENDENCY_ID
import app.veylcord.plugins.API_VERSION
import app.veylcord.plugins.DISCORD_DEPENDENCY_ID
import app.veylcord.plugins.PluginManifest
import app.veylcord.plugins.PluginPaths
import app.veylcord.plugins.Version
import app.veylcord.plugins.pluginLog
import app.veylcord.plugins.repos.DownloadedArtifact
import app.veylcord.plugins.repos.REPO_CHANNEL_LATEST
import app.veylcord.plugins.repos.RepoInstallAction
import app.veylcord.plugins.repos.installSubmit
import app.veylcord.plugins.repos.parseRepoIndex
import java.io.File
import java.nio.file.Files
import kotlin.test.*
import okio.FileSystem
import okio.Path.Companion.toPath

/** Installs the plugins and the repository index that `bundle/scripts/external-plugins` writes. */
class BuiltPluginsTest {
    private val built = File(checkNotNull(System.getProperty("veylcord.plugins")))
    private val dataDir: File = Files.createTempDirectory("veylcord-built-plugins").toFile()

    private val reserved = mapOf(API_DEPENDENCY_ID to API_VERSION, DISCORD_DEPENDENCY_ID to Version.parse("352.6"))
        .mapValues { (id, version) -> PluginManifest(id = id, name = id, description = "", author = "", version = version) }

    @AfterTest
    fun cleanup() {
        dataDir.deleteRecursively()
    }

    @Test
    fun `every plugin installs from the repository and is found`() {
        val index = parseRepoIndex(File(built, "index.json").readText(), REPO, pluginLog)
        val zips = built.listFiles { it.extension == "zip" }!!
        assertTrue(zips.isNotEmpty())
        assertEquals(zips.size, index.plugins.size, "the index drops invalid entries")

        val downloads = index.plugins.map { (id, plugin) ->
            val version = plugin.channels.getValue(REPO_CHANNEL_LATEST)
            val artifact = plugin.versions.getValue(version)
            val zip = File(built, artifact.url.removePrefix("$REPO/"))
            DownloadedArtifact(
                RepoInstallAction(
                    id, Version.parse(version), artifact.url, artifact.sha256, artifact.size,
                    REPO, REPO_CHANNEL_LATEST, hold = null,
                ),
                zip.readBytes(),
            )
        }

        val paths = PluginPaths(FileSystem.SYSTEM, dataDir.absolutePath.toPath())
        val applied = installSubmit(paths, downloads, isUpdate = { false }, isPendingReload = { false })
        assertEquals(index.plugins.keys, applied.map { it.manifest.id }.toSet())

        for (install in applied) {
            val repoPlugin = index.plugins.getValue(install.manifest.id)
            assertEquals(repoPlugin.versions.getValue(install.manifest.version).dependencies, install.manifest.dependencies)

            val script = File(install.dir.toFile(), checkNotNull(install.manifest.dist?.script))
            assertTrue(script.readText().startsWith("(function"))
        }

        val discovery = discoverExternalPlugins(dataDir.absolutePath, reserved)
        assertEquals(emptyMap(), discovery.failures)
        assertEquals(index.plugins.size, discovery.factories.size)
    }

    private companion object {
        const val REPO = "https://plugins.invalid"
    }
}
