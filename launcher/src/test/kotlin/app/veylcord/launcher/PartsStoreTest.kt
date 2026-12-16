package app.veylcord.launcher

import java.io.File
import kotlin.io.path.createTempDirectory
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class PartsStoreTest {
    private val root = createTempDirectory("veylcord").toFile()
    private val signer = TestSigner(File(root, "release-key"))
    private val server = TestServer()
    private val own = module(10300)
    private val patches = testParts.patches.readBytes()
    private var opened = 0

    @AfterTest
    fun cleanUp() {
        server.close()
        root.deleteRecursively()
    }

    private fun module(version: Int, signer: TestSigner = this.signer, packageName: String = MODULE_PACKAGE) =
        testApk(File(root, "module.apk"), signer, packageName, version).readBytes()

    private fun store(stamp: String = "1") = PartsStore(File(root, "parts"), signer.certificate, stamp, server.open) {
        opened++
        (if (it == "veylcord.apk") own else patches).inputStream()
    }

    private fun serve(name: String, bytes: ByteArray, sha256: String = sha256(bytes)): ReleaseFile {
        server.pages["/$name"] = TestServer.Page(bytes)
        return ReleaseFile("${server.address}/$name", bytes.size.toLong(), sha256)
    }

    private fun update(
        module: ByteArray = module(10400),
        patches: ByteArray = this.patches,
        discord: DiscordVersion = testParts.discord,
    ) = Update.Parts("1.4.0", 10400, discord, serve("module", module), serve("patches", patches))

    private fun assertInvalid(update: Update.Parts) {
        val store = store()
        val failure = assertFailsWith<ProblemException> { store.download(update) { _, _ -> } }
        assertEquals(Problem.UPDATE_INVALID, failure.problem, failure.message)
        assertEquals(10300, store.current().moduleInfo.versionCode)
        assertEquals(10300, store().current().moduleInfo.versionCode)
    }

    @Test
    fun `the launcher's own parts are unpacked once`() {
        val parts = store().current()
        assertEquals(10300, parts.moduleInfo.versionCode)
        assertEquals(testParts.discord, parts.discord)
        assertContentEquals(own, parts.module.readBytes())
        assertEquals(2, opened)
        store().current()
        assertEquals(2, opened)
        // The launcher itself was updated.
        store(stamp = "2").current()
        assertEquals(4, opened)
    }

    @Test
    fun `an update is used until the launcher has something newer`() {
        val store = store()
        val progress = mutableListOf<Pair<String, Long>>()
        val update = update()
        store.download(update) { file, bytes -> progress += file to bytes }
        assertEquals(10400, store.current().moduleInfo.versionCode)
        assertEquals(10400, store().current().moduleInfo.versionCode)
        assertEquals(listOf(PartsStore.MODULE, PartsStore.PATCHES), progress.map { it.first }.distinct())
        assertEquals(progress.map { it.second }.sorted(), progress.map { it.second })
        assertEquals(update.size, progress.last().second)

        val newer = PartsStore(File(root, "parts"), signer.certificate, "2", server.open) {
            (if (it == "veylcord.apk") module(10500) else patches).inputStream()
        }
        assertEquals(10500, newer.current().moduleInfo.versionCode)
        assertEquals(listOf("bundled"), File(root, "parts").list()!!.toList())
    }

    @Test
    fun `updates that can't be trusted change nothing`() {
        assertInvalid(update(module = module(10400, signer = TestSigner(File(root, "foreign-key")))))
        assertInvalid(update(module = module(10500)))
        assertInvalid(update(module = module(10400, packageName = "com.example")))
        assertInvalid(update(module = "Hello".toByteArray()))
        assertInvalid(update(patches = "Hello".toByteArray()))
        assertInvalid(update(patches = patches.copyOf(patches.size / 2)))
        assertInvalid(update(discord = DiscordVersion("353.0", 353000)))
        assertInvalid(update().run { copy(module = module.copy(sha256 = "00")) })
        assertInvalid(update().run { copy(patches = patches.copy(size = patches.size - 1)) })
        assertInvalid(update().run { copy(patches = patches.copy(size = patches.size + 1)) })
    }
}
