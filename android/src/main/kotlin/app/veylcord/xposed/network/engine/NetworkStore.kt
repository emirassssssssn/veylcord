package app.veylcord.xposed.network.engine

import app.veylcord.core.atomicWriteUtf8
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okio.FileSystem
import okio.Path

/** What the user said about the engine helping out on networks that block Discord. */
@Serializable
internal enum class Consent {
    @SerialName("unasked")
    UNASKED,

    @SerialName("granted")
    GRANTED,

    @SerialName("denied")
    DENIED,
}

@Serializable
internal data class NetworkSettings(
    val consent: Consent = Consent.UNASKED,
    /** Whether lookups may go to public DNS-over-HTTPS servers when the network's own answers can't be trusted. */
    val secureDns: Boolean = true,
)

/** What worked on a network, to apply it right away next time. */
@Serializable
internal data class NetworkProfile(
    val strategy: String,
    val secureDns: Boolean,
    /** When the direct connection was last tried, as a block may have been lifted since. */
    val directCheckedAt: Long,
)

/** Keeps the settings, and the [NetworkProfile] of each network, by [NetworkState.id]. */
internal class NetworkStore(
    private val fs: FileSystem,
    private val settingsFile: Path,
    private val profilesFile: Path,
    private val onError: (Throwable) -> Unit = {},
) {
    private val json = Json { ignoreUnknownKeys = true }
    private val profiles = LinkedHashMap(read<Map<String, NetworkProfile>>(profilesFile).orEmpty())

    @Volatile
    var settings: NetworkSettings = read(settingsFile) ?: NetworkSettings()
        private set

    @Synchronized
    fun updateSettings(change: (NetworkSettings) -> NetworkSettings) {
        val changed = change(settings)
        if (changed == settings) return
        settings = changed
        write(settingsFile, json.encodeToString(changed))
    }

    @Synchronized
    fun profile(network: String): NetworkProfile? = profiles[network]

    @Synchronized
    fun saveProfile(network: String, profile: NetworkProfile?) {
        if (profiles[network] == profile) return
        // Last in, last out.
        profiles.remove(network)
        if (profile != null) profiles[network] = profile
        while (profiles.size > MAX_PROFILES) profiles.remove(profiles.keys.first())
        write(profilesFile, json.encodeToString(profiles.toMap()))
    }

    private inline fun <reified T> read(file: Path): T? = try {
        if (fs.exists(file)) json.decodeFromString<T>(fs.read(file) { readUtf8() }) else null
    } catch (e: Exception) {
        onError(e)
        null
    }

    private fun write(file: Path, text: String) = try {
        fs.atomicWriteUtf8(file, text)
    } catch (e: Exception) {
        onError(e)
    }

    private companion object {
        const val MAX_PROFILES = 16
    }
}
