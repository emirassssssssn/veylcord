package app.veylcord.launcher

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI

/** What a download is doing. */
internal sealed interface DownloadEvent {
    /** Looks at a file from an earlier download. */
    data class Checking(val file: String) : DownloadEvent
    data class Connecting(val host: String) : DownloadEvent

    /** The numbers are of all files together. The total is null if a server doesn't say how large its file is. */
    data class Receiving(
        val file: String,
        val number: Int,
        val count: Int,
        val host: String,
        val bytes: Long,
        val total: Long?,
    ) : DownloadEvent

    /** The connection broke. The next try is after a pause. */
    data class Retrying(val host: String, val attempt: Int, val attempts: Int) : DownloadEvent

    /** Looks at what was downloaded. The bytes are those of the files that passed. */
    data class Verifying(val file: String, val bytes: Long, val total: Long) : DownloadEvent
}

/**
 * Downloads Discord's original APKs to [directory].
 *
 * They stay there, as a newer Veylcord often uses the same Discord. Android may delete them when it needs the space.
 */
internal class DiscordDownload(
    private val directory: File,
    private val mirrors: List<String> = Discord.MIRRORS,
    private val signers: Set<String> = Discord.CERTIFICATES,
    private val open: Opener = https,
    private val sleep: (Long) -> Unit = Thread::sleep,
) {
    fun size(): Long = directory.walk().filter { it.isFile }.sumOf { it.length() }

    /** How much an interrupted download of [version] has left. */
    fun partialSize(version: DiscordVersion): Long =
        directoryOf(version).listFiles().orEmpty().filter { it.extension == PARTIAL }.sumOf { it.length() }

    /** Whether all files of [version] are there. They are checked again before they are used. */
    fun isComplete(version: DiscordVersion, abis: List<String>): Boolean =
        partsFor(abis).all { File(directoryOf(version), "$it.apk").isFile }

    fun directoryOf(version: DiscordVersion) = File(directory, version.code.toString())

    fun clear() {
        directory.deleteRecursively()
    }

    /** Returns the APKs of [version] for a phone with [abis], the base APK first. Only downloads what is missing. */
    fun get(
        version: DiscordVersion,
        abis: List<String>,
        tries: Int = TRIES,
        onEvent: (DownloadEvent) -> Unit,
    ): List<File> = plan(version, abis, tries, onEvent).run {
        if (!isComplete) {
            connect()
            download()
            verify()
        }
        files
    }

    /** Looks at what is there already. The steps after that are separate, so that the screen can tell them apart. */
    fun plan(
        version: DiscordVersion,
        abis: List<String>,
        tries: Int = TRIES,
        onEvent: (DownloadEvent) -> Unit,
    ): Plan {
        val parts = partsFor(abis)
        val target = directoryOf(version)
        directory.listFiles().orEmpty().filter { it != target }.forEach { it.deleteRecursively() }
        target.mkdirs()

        val missing = parts.filter { part ->
            val file = File(target, "$part.apk")
            if (!file.isFile) return@filter true
            onEvent(DownloadEvent.Checking(file.name))
            try {
                check(file, version, part)
                false
            } catch (_: ProblemException) {
                // A cancellation breaks the check too, which says nothing about the file.
                interruptible()
                file.delete()
                true
            }
        }
        return Plan(version, target, parts, missing.map { Part(it, File(target, "$it.apk")) }, tries, onEvent)
    }

    internal class Part(val name: String, val file: File) {
        val partial = File(file.path + ".$PARTIAL")
        var size: Long? = null

        /** The servers that are left to try, the best one first. */
        var mirrors = emptyList<String>()

        /** Where [partial] comes from. Null if an earlier try left all of it. */
        var source: String? = null
    }

    inner class Plan internal constructor(
        private val version: DiscordVersion,
        private val target: File,
        private val parts: List<String>,
        private val missing: List<Part>,
        private val tries: Int,
        private val onEvent: (DownloadEvent) -> Unit,
    ) {
        val isComplete = missing.isEmpty()
        val missingCount = missing.size

        /** How much of it an earlier download has left. */
        val kept: Long get() = missing.sumOf { it.partial.length() }

        /** What there is to download, with what is already there of it. Null before [connect], or if nobody knows. */
        val total: Long? get() = missing.sumOfOrNull { it.size }

        val files: List<File> get() = parts.map { File(target, "$it.apk") }

        /** Finds out which server has the files, and how large they are. */
        fun connect() {
            var order = mirrors
            for (part in missing) {
                val mirror = part.findMirror(order)
                // What works for one file comes first for the next. The others are for when it stops working.
                order = listOf(mirror) + (mirrors - mirror)
                part.mirrors = order
            }
        }

        /** Returns the first of [servers] that has the file. They only get another chance if none of them answers. */
        private fun Part.findMirror(servers: List<String>): String {
            var failures = 0
            while (true) {
                mirrors = servers
                try {
                    return fromAny { mirror ->
                        onEvent(DownloadEvent.Connecting(hostOf(mirror)))
                        size = try {
                            sizeOf(address(mirror))
                        } catch (e: IOException) {
                            throw unreachable(mirror, e)
                        }
                        mirror
                    }
                } catch (e: ProblemException) {
                    if (e.problem != Problem.DOWNLOAD_UNREACHABLE || ++failures >= tries) throw e
                    pause(servers.first(), failures)
                }
            }
        }

        fun download() {
            requireSpace(missing.sumOf { it.size ?: 0 } - kept)
            missing.forEach { it.fromAny { mirror -> it.download(mirror) } }
        }

        /** Makes sure that the files are Discord. If one isn't, the next server gets a chance to do better. */
        fun verify() {
            for (part in missing) {
                var failure: ProblemException? = null
                while (true) {
                    interruptible()
                    onEvent(DownloadEvent.Verifying(part.file.name, sizeUntil(part), sizeUntil(null)))
                    try {
                        check(part.partial, version, part.name)
                        break
                    } catch (e: ProblemException) {
                        // As in plan, a cancellation says nothing about the file.
                        interruptible()
                        part.partial.delete()
                        part.source?.let { part.mirrors -= it }
                        failure?.let(e::addSuppressed)
                        failure = e
                        if (part.mirrors.isEmpty()) throw e
                        part.fromAny(failure) { mirror -> part.download(mirror) }
                    }
                }
                if (!part.partial.renameTo(part.file)) throw IOException("${part.name} can't be saved")
            }
        }

        private fun sizeUntil(part: Part?) = missing.takeWhile { it !== part }.sumOf { it.diskSize }

        private val Part.diskSize get() = if (file.isFile) file.length() else partial.length()

        private fun Part.address(mirror: String) = "$mirror/tracker/download/${version.code}/$name"

        /** Tries [block] with each server, until it works. Leaves out those that don't. */
        private fun <T> Part.fromAny(earlier: ProblemException? = null, block: (String) -> T): T {
            val failures = listOfNotNull(earlier).toMutableList()
            for (mirror in mirrors) {
                try {
                    return block(mirror)
                } catch (e: ProblemException) {
                    if (e.problem == Problem.NO_SPACE) throw e
                    mirrors = mirrors - mirror
                    failures += e
                }
            }
            // A server that can't be reached may well have the file, so that's what the user should hear about.
            val failure = failures.minBy { IMPORTANCE.indexOf(it.problem) }
            failures.filter { it !== failure }.forEach(failure::addSuppressed)
            throw failure
        }

        private fun Part.download(mirror: String) {
            // An earlier try may have got everything, but not have come to the check.
            if (size != null && partial.length() == size) return
            onEvent(DownloadEvent.Connecting(hostOf(mirror)))
            source = mirror
            retrying(mirror, partial::length) {
                resume(address(mirror), partial) { bytes, total ->
                    size = total
                    onEvent(
                        DownloadEvent.Receiving(
                            file = file.name,
                            number = missing.indexOf(this) + 1,
                            count = missing.size,
                            host = hostOf(mirror),
                            bytes = missing.sumOf { if (it === this) bytes else it.diskSize },
                            total = this@Plan.total,
                        ),
                    )
                }
            }
        }

        /** Runs [block] again if the connection breaks. [received] tells whether it got any further. */
        private fun <T> retrying(mirror: String, received: () -> Long, block: () -> T): T {
            var failures = 0
            while (true) {
                val before = received()
                try {
                    return block()
                } catch (e: IOException) {
                    if (received() > before) failures = 0
                    if (++failures >= tries) throw unreachable(mirror, e)
                    pause(mirror, failures)
                }
            }
        }

        private fun pause(mirror: String, failures: Int) {
            onEvent(DownloadEvent.Retrying(hostOf(mirror), failures + 1, tries))
            sleep(failures * PAUSE)
        }

        private fun unreachable(mirror: String, e: IOException) =
            ProblemException(Problem.DOWNLOAD_UNREACHABLE, "$mirror: $e", e)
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

    /** Asks for a single byte, as the answer says how large the file is. Returns null if it doesn't. */
    private fun sizeOf(url: String): Long? = open.use(url, { it.setRequestProperty("Range", "bytes=0-0") }) {
        when (val status = it.responseCode) {
            HttpURLConnection.HTTP_PARTIAL -> it.rangeTotal
            HttpURLConnection.HTTP_OK -> it.contentLengthLong.takeIf { size -> size > 0 }
            else -> refuse(url, status)
        }
    }

    /** Downloads [url] to [file], and goes on where an earlier try stopped. */
    private fun resume(url: String, file: File, onProgress: (Long, Long?) -> Unit) {
        val offset = file.length()
        val prepare = { connection: HttpURLConnection ->
            if (offset > 0) connection.setRequestProperty("Range", "bytes=$offset-")
        }
        open.use(url, prepare) { connection ->
            when (val status = connection.responseCode) {
                HttpURLConnection.HTTP_OK ->
                    connection.save(file, 0, connection.contentLengthLong.takeIf { it > 0 }, onProgress)

                HttpURLConnection.HTTP_PARTIAL -> {
                    val total = connection.rangeTotal ?: throw IOException("No Content-Range")
                    connection.save(file, offset, total, onProgress)
                }

                RANGE_NOT_SATISFIABLE -> if (connection.rangeTotal != offset) {
                    file.delete()
                    throw IOException("The partial file is wrong")
                }

                else -> refuse(url, status)
            }
        }
    }

    private fun refuse(url: String, status: Int): Nothing {
        if (status != HttpURLConnection.HTTP_NOT_FOUND) throw IOException("HTTP $status")
        throw ProblemException(Problem.DOWNLOAD_MISSING, "$url: HTTP $status")
    }

    // From "bytes 100-999/1000", or "bytes */1000" if there's nothing after the offset.
    private val HttpURLConnection.rangeTotal: Long?
        get() = getHeaderField("Content-Range")?.substringAfterLast('/')?.toLongOrNull()

    private fun HttpURLConnection.save(file: File, offset: Long, total: Long?, onProgress: (Long, Long?) -> Unit) {
        if (total != null) requireSpace(total - offset)
        onProgress(offset, total)
        FileOutputStream(file, offset > 0).use { output ->
            inputStream.use { it.copyTo(output::write) { copied -> onProgress(offset + copied, total) } }
        }
        // Without a size, only the check of the signature can tell if something is missing.
        if (total != null && file.length() != total) throw IOException("Got ${file.length()} of $total bytes")
    }

    private fun requireSpace(bytes: Long) {
        val space = directory.usableSpace
        if (space < bytes + SPARE_BYTES) throw ProblemException(Problem.NO_SPACE, "$space bytes are free")
    }

    companion object {
        const val TRIES = 4
        private const val BASE = "base"
        private const val PARTIAL = "part"
        private const val RANGE_NOT_SATISFIABLE = 416
        private const val PAUSE = 1500L
        private const val SPARE_BYTES = 32L * 1024 * 1024
        private val IMPORTANCE =
            listOf(Problem.DOWNLOAD_UNREACHABLE, Problem.DOWNLOAD_INVALID, Problem.DOWNLOAD_MISSING)
        private val ABIS = setOf("arm64-v8a", "armeabi-v7a", "x86_64")

        /** The servers only have the splits for English and for the most common kind of screen. Others can use them. */
        private fun partsFor(abis: List<String>): List<String> {
            val abi = abis.firstOrNull { it in ABIS }
                ?: throw ProblemException(Problem.INSTALL_INCOMPATIBLE, "Discord has nothing for $abis")
            return listOf(BASE, "config.${abi.replace('-', '_')}", "config.en", "config.xxhdpi")
        }

        /** The sum, or null if one of them isn't known. */
        private inline fun <T> List<T>.sumOfOrNull(value: (T) -> Long?): Long? {
            var sum = 0L
            for (item in this) sum += value(item) ?: return null
            return sum
        }
    }
}

internal fun hostOf(url: String): String = URI(url).host.orEmpty()
