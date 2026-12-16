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
    /** Other strategies that got through, the best first. */
    val alternatives: List<String> = emptyList(),
) {
    val helps get() = strategy != Strategy.DIRECT.id || secureDns
}

/**
 * Keeps the settings, the [NetworkProfile] of each network, by [NetworkState.id], and the addresses of Discord's servers.
 *
 * Other hosts that the app connects to are never saved.
 */
internal class NetworkStore(
    private val fs: FileSystem,
    private val settingsFile: Path,
    private val profilesFile: Path,
    private val addressesFile: Path,
    private val endpoints: DiscordEndpoints = DiscordEndpoints(),
    private val onError: (Throwable) -> Unit = {},
) : AddressBook {
    private val json = Json { ignoreUnknownKeys = true }
    private val profiles = LinkedHashMap(read<Map<String, NetworkProfile>>(profilesFile).orEmpty())
    private val addresses = LinkedHashMap(read<Map<String, List<String>>>(addressesFile).orEmpty())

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

    /** The profile of the last network where Discord couldn't be reached without help. */
    @Synchronized
    fun latestHelp(): NetworkProfile? = profiles.values.lastOrNull { it.helps }

    @Synchronized
    fun saveProfile(network: String, profile: NetworkProfile) {
        if (profiles[network] == profile && profiles.keys.last() == network) return
        // Last in, last out.
        profiles.remove(network)
        profiles[network] = profile
        while (profiles.size > MAX_PROFILES) profiles.remove(profiles.keys.first())
        write(profilesFile, json.encodeToString(profiles.toMap()))
    }

    @Synchronized
    override fun load(): Map<String, List<String>> =
        endpoints.addresses + addresses.filterValues { it.isNotEmpty() && it.all(ADDRESS::matches) }

    @Synchronized
    override fun save(host: String, addresses: List<String>) {
        if (!endpoints.isDiscord(host) || host !in this.addresses && this.addresses.size >= MAX_HOSTS) return
        this.addresses[host] = addresses
        write(addressesFile, json.encodeToString(this.addresses.toMap()))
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
        const val MAX_HOSTS = 32

        /** Only literal addresses, as anything else would be looked up. */
        val ADDRESS = Regex("""\d{1,3}(\.\d{1,3}){3}|[0-9a-fA-F:]*:[0-9a-fA-F:]*""")
    }
}
