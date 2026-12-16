package app.veylcord.launcher

import java.io.File
import kotlin.io.path.createTempDirectory
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull

class StateTest {
    private val offer = Offer(DiscordVersion("352.6", 352), "1.3", 3)
    private val file = ReleaseFile("https://example.com", 1, "00")

    private fun installed(discord: Long = 352, module: Long? = 3, ours: Boolean = true) = Installed(
        DiscordVersion("$discord.6", discord),
        module?.let { ApkInfo(MODULE_PACKAGE, it, "1.$it", null) },
        ours,
    )

    private fun ready(versionCode: Long = 352) = ReadyInstall("352.6", versionCode, "1.3", listOf("base.apk"))

    private fun situation(installed: Installed?, ready: ReadyInstall? = null, update: Update? = null) =
        State(installed, offer, ready, update).situation

    @Test
    fun `the main button follows from what is installed`() {
        assertEquals(Situation.LOADING, State().situation)
        assertEquals(Situation.NOT_INSTALLED, situation(null))
        assertEquals(Situation.INSTALLED, situation(installed()))
        assertEquals(Situation.INSTALLED, situation(installed(discord = 353, module = 4)))
        assertEquals(Situation.OUTDATED, situation(installed(discord = 351)))
        assertEquals(Situation.OUTDATED, situation(installed(module = 2)))
        assertEquals(Situation.OUTDATED, situation(installed(module = null)))
        assertEquals(Situation.WORKING, State(offer = offer, work = Work(Work.Step.READING)).situation)
    }

    @Test
    fun `an update from the internet is what gets installed`() {
        val update = Update.Parts("1.4", 4, DiscordVersion("353.0", 353), file, file)
        assertEquals(Situation.OUTDATED, situation(installed(), update = update))
        assertEquals(Situation.INSTALLED, situation(installed(discord = 353, module = 4), update = update))
        assertEquals(Offer(DiscordVersion("353.0", 353), "1.4", 4), State(offer = offer, update = update).target)

        val launcher = Update.Launcher("1.2", 2, file)
        assertEquals(Situation.INSTALLED, situation(installed(), update = launcher))
        assertEquals(offer, State(offer = offer, update = launcher).target)
    }

    @Test
    fun `the old one is only removed if Android would not replace it`() {
        assertEquals(Situation.READY, situation(null, ready()))
        assertEquals(Situation.READY, situation(installed(), ready()))
        assertEquals(Situation.READY, situation(installed(), ready(353)))
        assertEquals(Situation.NEEDS_REMOVAL, situation(installed(ours = false), ready()))
        assertEquals(Situation.NEEDS_REMOVAL, situation(installed(), ready(351)))
    }

    @Test
    fun `a ready install survives a restart, unless a file is missing`() {
        val directory = File(createTempDirectory("veylcord").toFile(), "ready")
        val store = ReadyStore(directory)
        assertNull(store.load())

        store.prepare()
        val apk = File(directory, "base.apk").apply { writeText("APK") }
        assertNull(store.load())
        store.save(ready())
        assertEquals(ready(), ReadyStore(directory).load())
        assertEquals(listOf(apk), store.files(ready()))

        apk.delete()
        assertNull(store.load())
        store.clear()
        assertFalse(directory.exists())
    }
}
