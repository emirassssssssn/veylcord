package app.veylcord.launcher

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.zip.ZipFile

/** What turns Discord into Veylcord. */
internal class Parts(
    /** The app that runs inside of Discord. */
    val module: File,
    /** What puts it there. */
    val patches: File,
    /** What [patches] have to be signed with. */
    val publicKey: String,
) {
    val moduleInfo = readApkInfo(module)

    /** The only Discord version that the patches work with. */
    val discord = readTarget(patches, publicKey)
}

/**
 * Keeps the newest [Parts]: the ones that the launcher came with, or newer ones that it downloaded.
 *
 * [openAsset] opens what is inside of the launcher, and [stamp] changes when the launcher is updated.
 * [certificate] is what the launcher itself is signed with.
 */
internal class PartsStore(
    private val directory: File,
    private val certificate: String,
    private val stamp: String,
    private val open: Opener = https,
    private val openAsset: (String) -> InputStream,
) {
    private val bundled = File(directory, "bundled")
    private val downloaded = File(directory, "downloaded")
    private var current: Parts? = null

    /** The patches of the launcher itself say whose patches it takes. */
    private val publicKey by lazy {
        ZipFile(File(bundled, PATCHES)).use { it.getInputStream(it.getEntry("manifest.pubkey")).readBytes().toHex() }
    }

    @Synchronized
    fun current(): Parts = current ?: load().also { current = it }

    private fun load(): Parts {
        unpack()
        val own = read(bundled)
        val newer = if (downloaded.isDirectory) runCatching { read(downloaded) }.getOrNull() else null
        // A cancellation breaks the reading too, which says nothing about the files.
        interruptible()
        if (newer != null && newer.moduleInfo.versionCode > own.moduleInfo.versionCode) return newer
        // A newer launcher came with something newer.
        downloaded.deleteRecursively()
        return own
    }

    private fun unpack() {
        val marker = File(bundled, "stamp")
        if (marker.isFile && marker.readText() == stamp) return
        bundled.deleteRecursively()
        bundled.mkdirs()
        for (name in listOf(MODULE, PATCHES)) {
            openAsset(name).use { input -> File(bundled, name).outputStream().use(input::copyTo) }
        }
        marker.writeText(stamp)
    }

    private fun read(from: File) = Parts(File(from, MODULE), File(from, PATCHES), publicKey)

    /** Downloads [update], which is then [current]. [onProgress] gets the file, and how many bytes of all there are. */
    fun download(update: Update.Parts, onProgress: (String, Long) -> Unit) {
        current() // Unpacks the key.
        val temporary = File(directory, "downloading")
        temporary.deleteRecursively()
        temporary.mkdirs()
        try {
            val module = File(temporary, MODULE)
            open.download(update.module, module) { onProgress(MODULE, it) }
            checkUpdate(module, MODULE_PACKAGE, update.versionCode, certificate)
            open.download(update.patches, File(temporary, PATCHES)) { onProgress(PATCHES, update.module.size + it) }
            if (read(temporary).discord != update.discord) {
                throw ProblemException(Problem.UPDATE_INVALID, "The patches are for another Discord version")
            }
            synchronized(this) {
                downloaded.deleteRecursively()
                if (!temporary.renameTo(downloaded)) throw IOException("The update can't be saved")
                current = null
            }
        } finally {
            temporary.deleteRecursively()
        }
    }

    companion object {
        const val MODULE = "veylcord.apk"
        const val PATCHES = "veylcord.reseam"
    }
}
