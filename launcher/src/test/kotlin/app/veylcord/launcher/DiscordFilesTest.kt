package app.veylcord.launcher

import java.io.File
import java.util.zip.ZipOutputStream
import kotlin.io.path.createTempDirectory
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class DiscordFilesTest {
    private val root = createTempDirectory("veylcord").toFile()
    private val discord = TestSigner(File(root, "discord-key"))
    private val version = DiscordVersion("352.6 - Alpha", 352206)

    @AfterTest
    fun cleanUp() {
        root.deleteRecursively()
    }

    private fun directory(name: String) = File(root, name).apply { mkdirs() }

    private fun original() = listOf(null, "config.arm64_v8a", "config.tr").map { split ->
        testApk(File(directory("original"), "${split ?: "base"}.apk"), discord, split = split)
    }

    private fun assertProblem(problem: Problem, block: () -> Unit) {
        assertEquals(problem, assertFailsWith<ProblemException>(block = block).problem)
    }

    @Test
    fun `an archive is unpacked`() {
        val apks = original()
        val archive = File(directory("picked"), "picked-0")
        ZipOutputStream(archive.outputStream()).use { zip ->
            zip.add("info.json", "{}".toByteArray())
            zip.add("../../base.apk", apks[0].readBytes())
            zip.add("splits/config.arm64_v8a.APK", apks[1].readBytes())
        }

        val files = unpack(archive, directory("work"))
        assertEquals(listOf("picked-0-0.apk", "picked-0-1.apk"), files.map { it.name })
        assertTrue(files.all { it.parentFile == directory("work") })

        val checked = checkedApks(files, version, setOf(discord.certificate))
        assertEquals(listOf("base.apk", "config.arm64_v8a.apk"), checked.map { it.name })
        assertEquals(listOf(apks[0]), unpack(apks[0], directory("work")))
    }

    @Test
    fun `other files are refused`() {
        val text = File(root, "text").apply { writeText("Hello") }
        assertProblem(Problem.NOT_AN_APK) { unpack(text, directory("work")) }

        val empty = File(root, "empty.zip")
        ZipOutputStream(empty.outputStream()).use { it.add("readme.txt", "Hello".toByteArray()) }
        assertProblem(Problem.NOT_AN_APK) { unpack(empty, directory("work")) }
        assertProblem(Problem.NOT_AN_APK) { readApkInfo(empty) }
    }

    @Test
    fun `only original files of the right version are accepted`() {
        val apks = original()
        fun check(files: List<File>, signers: Set<String> = setOf(discord.certificate)) =
            checkedApks(files, version, signers)

        assertEquals(apks, check(apks))
        assertProblem(Problem.NOT_OFFICIAL) { check(apks, Discord.CERTIFICATES) }
        assertProblem(Problem.NO_BASE) { check(apks.drop(1)) }
        assertProblem(Problem.NO_BASE) { check(emptyList()) }

        val other = testApk(File(root, "other.apk"), discord, packageName = "com.example")
        assertProblem(Problem.NOT_DISCORD) { check(apks + other) }

        val old = testApk(File(root, "old.apk"), discord, versionCode = 1, split = "config.xxhdpi")
        assertProblem(Problem.WRONG_VERSION) { check(apks + old) }

        // One foreign split is enough to run foreign code.
        val foreign = testApk(File(root, "foreign.apk"), TestSigner(directory("foreign-key")), split = "config.xxhdpi")
        assertProblem(Problem.NOT_OFFICIAL) { check(apks + foreign) }
    }

    @Test
    fun `a changed byte breaks the signature`() {
        val apk = original().first()
        val bytes = apk.readBytes()
        bytes[100] = (bytes[100] + 1).toByte()
        val changed = File(root, "changed.apk").apply { writeBytes(bytes) }
        val signers = runCatching { verifiedSigners(changed) }.getOrDefault(emptySet())
        assertEquals(emptySet(), signers)
    }
}
