package app.veylcord.launcher

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection

/** How far the download of one of Discord's APKs is. */
internal data class DownloadProgress(val file: Int, val files: Int, val bytes: Long, val totalBytes: Long)

/**
 * Downloads Discord's original APKs to [directory].
 *
 * They stay there, as a newer Veylcord often uses the same Discord. Android may delete them when it needs the space.
 */
internal class DiscordDownload(
    private val directory: File,
    private val mirrors: List<String> = Discord.MIRRORS,
    private val signers: Set<String> = Discord.CERTIFICATES,
    private val open: Opener = ::openHttps,
    private val sleep: (Long) -> Unit = Thread::sleep,
) {
    fun size(): Long = directory.walk().filter { it.isFile }.sumOf { it.length() }

    fun clear() {
        directory.deleteRecursively()
    }

    /** Returns the APKs of [version] for a phone with [abis], the base APK first. Only downloads what is missing. */
    fun get(version: DiscordVersion, abis: List<String>, onProgress: (DownloadProgress) -> Unit): List<File> {
        val target = File(directory, version.code.toString())
        directory.listFiles().orEmpty().filter { it != target }.forEach { it.deleteRecursively() }
        target.mkdirs()

        val parts = partsFor(abis)
        return parts.mapIndexed { index, part ->
            File(target, "$part.apk").also { file ->
                get(version, part, file) { bytes, total ->
                    onProgress(DownloadProgress(index + 1, parts.size, bytes, total))
                }
            }
        }
    }

    private fun get(version: DiscordVersion, part: String, file: File, onProgress: (Long, Long) -> Unit) {
        if (file.isFile) {
            if (runCatching { check(file, version, part) }.isSuccess) return
            file.delete()
        }

        val partial = File(file.path + ".part")
        var failure: ProblemException? = null
        for (mirror in mirrors) {
            try {
                download("$mirror/tracker/download/${version.code}/$part", partial, onProgress)
                try {
                    check(partial, version, part)
                } catch (e: ProblemException) {
                    partial.delete()
                    throw e
                }
                if (!partial.renameTo(file)) throw IOException("$part can't be saved")
                return
            } catch (e: ProblemException) {
                if (e.problem == Problem.NO_SPACE) throw e
                failure?.let(e::addSuppressed)
                failure = e
            }
        }
        throw failure!!
    }

    /** Makes sure that [file] is what was asked for. The servers could send anything. */
    private fun check(file: File, version: DiscordVersion, part: String) {
        fun fail(reason: String): Nothing = throw ProblemException(Problem.DOWNLOAD_INVALID, "$part $reason")

        val info = try {
            readApkInfo(file)
        } catch (e: ProblemException) {
            throw ProblemException(Problem.DOWNLOAD_INVALID, "$part isn't an APK", e)
        }
        if (info.packageName != Discord.PACKAGE) fail("is ${info.packageName}")
        if (info.versionCode != version.code) fail("has version ${info.versionCode}")
        if ((info.split ?: BASE) != part) fail("is ${info.split ?: BASE}")
        if (verifiedSigners(file).none { it in signers }) fail("isn't signed by Discord")
    }

    /** Downloads [url] to [file], and goes on where an earlier try stopped. Tries again if the connection breaks. */
    private fun download(url: String, file: File, onProgress: (Long, Long) -> Unit) {
        var failures = 0
        while (true) {
            val before = file.length()
            try {
                return resume(url, file, onProgress)
            } catch (e: IOException) {
                if (file.length() > before) failures = 0
                if (++failures == TRIES) throw ProblemException(Problem.DOWNLOAD_UNREACHABLE, "$url: $e", e)
                sleep(failures * PAUSE)
            }
        }
    }

    private fun resume(url: String, file: File, onProgress: (Long, Long) -> Unit) {
        val offset = file.length()
        val prepare = { connection: HttpURLConnection ->
            if (offset > 0) connection.setRequestProperty("Range", "bytes=$offset-")
        }
        open.use(url, prepare) { connection ->
            val status = connection.responseCode
            // "bytes 100-999/1000", or "bytes */1000" if there's nothing after the offset.
            val total = connection.getHeaderField("Content-Range")?.substringAfterLast('/')?.toLongOrNull()
            when (status) {
                HttpURLConnection.HTTP_OK -> {
                    val size = connection.contentLengthLong
                    if (size <= 0) throw IOException("No size")
                    connection.save(file, 0, size, onProgress)
                }

                HttpURLConnection.HTTP_PARTIAL -> {
                    if (total == null) throw IOException("No Content-Range")
                    connection.save(file, offset, total, onProgress)
                }

                RANGE_NOT_SATISFIABLE -> if (total != offset) {
                    file.delete()
                    throw IOException("The partial file is wrong")
                }

                HttpURLConnection.HTTP_NOT_FOUND ->
                    throw ProblemException(Problem.DOWNLOAD_MISSING, "$url: HTTP $status")

                else -> throw IOException("HTTP $status")
            }
        }
    }

    private fun HttpURLConnection.save(file: File, offset: Long, total: Long, onProgress: (Long, Long) -> Unit) {
        val space = file.parentFile!!.usableSpace
        if (space < total - offset + SPARE_BYTES) throw ProblemException(Problem.NO_SPACE, "$space bytes are free")

        FileOutputStream(file, offset > 0).use { output ->
            inputStream.use { it.copyTo(output::write) { copied -> onProgress(offset + copied, total) } }
        }
        if (file.length() != total) throw IOException("Got ${file.length()} of $total bytes")
    }

    private companion object {
        const val BASE = "base"
        const val RANGE_NOT_SATISFIABLE = 416
        const val TRIES = 4
        const val PAUSE = 1500L
        const val SPARE_BYTES = 32L * 1024 * 1024

        /** The servers only have the splits for English and for the most common kind of screen. Others can use them. */
        fun partsFor(abis: List<String>): List<String> {
            val abi = abis.firstOrNull { it in ABIS }
                ?: throw ProblemException(Problem.INSTALL_INCOMPATIBLE, "Discord has nothing for $abis")
            return listOf(BASE, "config.${abi.replace('-', '_')}", "config.en", "config.xxhdpi")
        }

        val ABIS = setOf("arm64-v8a", "armeabi-v7a", "x86_64")
    }
}
