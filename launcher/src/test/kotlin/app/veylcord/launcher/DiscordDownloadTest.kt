package app.veylcord.launcher

import java.io.File
import kotlin.concurrent.thread
import kotlin.io.path.createTempDirectory
import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertTrue

class DiscordDownloadTest {
    private val root = createTempDirectory("veylcord").toFile()
    private val signer = TestSigner(File(root, "discord-key"))
    private val first = TestServer()
    private val second = TestServer()
    private val directory = File(root, "downloads")
    private val version = DiscordVersion("352.6 - Alpha", 352206)
    private val parts = listOf("base", "config.arm64_v8a", "config.en", "config.xxhdpi")
    private val arm64 = listOf("arm64-v8a", "armeabi-v7a")

    private val originals = parts.associateWith { part ->
        testApk(
            File(root, "$part.apk"),
            signer,
            split = part.takeIf { it != "base" },
            // Random, so a piece in the wrong place can't go unnoticed.
            data = Random(part.hashCode()).nextBytes(if (part == "base") 1_000_000 else 1_000),
        ).readBytes()
    }

    private fun path(part: String, version: DiscordVersion = this.version) = "/tracker/download/${version.code}/$part"

    private fun serve(server: TestServer = first, supportsRange: Boolean = true) =
        originals.forEach { (part, bytes) -> server.pages[path(part)] = TestServer.Page(bytes, supportsRange) }

    private val pauses = mutableListOf<Long>()

    private fun download(signers: Set<String> = setOf(signer.certificate)) =
        DiscordDownload(directory, listOf(first.address, second.address), signers, first.open, pauses::add)

    private fun get(onProgress: (DownloadProgress) -> Unit = {}) = download().get(version, arm64, onProgress)

    private fun assertProblem(problem: Problem, block: () -> Unit): ProblemException =
        assertFailsWith<ProblemException>(block = block).also { assertEquals(problem, it.problem, it.message) }

    private fun assertComplete(files: List<File>) {
        assertEquals(parts.map { "$it.apk" }, files.map { it.name })
        for ((part, file) in parts.zip(files)) assertContentEquals(originals[part], file.readBytes(), part)
        assertTrue(directory.walk().none { it.extension == "part" })
    }

    @AfterTest
    fun cleanUp() {
        first.close()
        second.close()
        root.deleteRecursively()
    }

    @Test
    fun `everything is downloaded once`() {
        serve()
        val progress = mutableListOf<DownloadProgress>()
        assertComplete(get(progress::add))
        assertEquals(parts.map(::path), first.requests.map { it.path })
        assertEquals(progress.sortedWith(compareBy({ it.file }, { it.bytes })), progress)
        assertEquals(1f, progress.last().fraction)
        assertEquals(4, progress.last().file)

        first.requests.clear()
        assertComplete(get())
        assertEquals(emptyList(), first.requests)
        assertEquals(originals.values.sumOf { it.size.toLong() }, download().size())
    }

    @Test
    fun `other processors get their own files`() {
        assertProblem(Problem.DOWNLOAD_MISSING) { download().get(version, listOf("armeabi-v7a", "armeabi")) {} }
        val arm = testApk(File(root, "arm.apk"), signer, split = "config.armeabi_v7a")
        serve()
        first.pages[path("config.armeabi_v7a")] = TestServer.Page(arm.readBytes())
        assertEquals("config.armeabi_v7a.apk", download().get(version, listOf("armeabi-v7a", "armeabi")) {}[1].name)
        assertProblem(Problem.INSTALL_INCOMPATIBLE) { download().get(version, listOf("riscv64")) {} }
    }

    @Test
    fun `a broken connection goes on where it stopped`() {
        serve()
        first.breakAfter += listOf(300_000, 200_000)
        assertComplete(get())
        val base = first.requests.filter { it.path == path("base") }
        assertEquals(listOf(null, "bytes=300000-", "bytes=500000-"), base.map { it.range })
        assertEquals(2, pauses.size)
        assertEquals(emptyList(), second.requests)
    }

    @Test
    fun `a later try goes on too`() {
        serve()
        first.breakAfter += listOf(300_000, 0, 0, 0, 0)
        assertProblem(Problem.DOWNLOAD_MISSING) { get() } // The second server has nothing.
        assertComplete(get())
        assertEquals("bytes=300000-", first.requests.last { it.path == path("base") }.range)
    }

    @Test
    fun `servers that can't continue start again`() {
        serve(supportsRange = false)
        first.breakAfter += 300_000
        assertComplete(get())
    }

    @Test
    fun `a file that was complete already isn't downloaded again`() {
        serve()
        File(directory, "352206").mkdirs()
        File(directory, "352206/base.apk.part").writeBytes(originals.getValue("base"))
        assertComplete(get())
        assertEquals(1, first.requests.count { it.path == path("base") })
    }

    @Test
    fun `the second server helps out`() {
        serve(second)
        assertComplete(get())

        directory.deleteRecursively()
        originals.keys.forEach { first.pages[path(it)] = TestServer.Page(ByteArray(0), status = 503) }
        assertComplete(get())
    }

    @Test
    fun `files that Discord didn't sign are refused`() {
        val foreign = TestSigner(File(root, "foreign-key"))
        serve()
        val fake = testApk(File(root, "fake.apk"), foreign, data = Random(1).nextBytes(5_000)).readBytes()
        first.pages[path("base")] = TestServer.Page(fake)
        second.pages[path("base")] = TestServer.Page(fake)
        assertProblem(Problem.DOWNLOAD_INVALID) { get() }
        assertEquals(0, download().size())

        // The other server has the right one.
        serve(second)
        assertComplete(get())
    }

    @Test
    fun `wrong files are refused`() {
        serve()
        fun refuse(bytes: ByteArray) {
            first.pages[path("base")] = TestServer.Page(bytes)
            second.pages[path("base")] = TestServer.Page(bytes)
            assertProblem(Problem.DOWNLOAD_INVALID) { get() }
        }
        refuse("<html>Blocked</html>".toByteArray())
        refuse(originals.getValue("config.en"))
        refuse(testApk(File(root, "old.apk"), signer, versionCode = 351000).readBytes())
        refuse(testApk(File(root, "other.apk"), signer, packageName = "com.example").readBytes())
    }

    @Test
    fun `a file that changed on the disk is downloaded again`() {
        serve()
        val base = get().first()
        base.writeBytes(base.readBytes().also { it[500_000]++ })
        assertComplete(get())
        assertEquals(2, first.requests.count { it.path == path("base") })
    }

    @Test
    fun `older versions are deleted`() {
        serve()
        val old = File(directory, "351000/base.apk").apply { parentFile.mkdirs() }.apply { writeText("Old") }
        get()
        assertFalse(old.exists())
    }

    @Test
    fun `nothing reachable`() {
        first.close()
        second.close()
        assertProblem(Problem.DOWNLOAD_UNREACHABLE) { get() }
    }

    @Test
    fun `it can be stopped`() {
        serve()
        var failure: Throwable? = null
        val worker = thread(start = false) {
            failure = runCatching {
                get { if (it.bytes > 100_000) Thread.currentThread().interrupt() }
            }.exceptionOrNull()
        }
        worker.start()
        worker.join(10_000)
        assertIs<InterruptedException>(failure)
        assertTrue(File(directory, "352206/base.apk.part").length() > 0)
        assertComplete(get())
    }
}
