package app.veylcord.launcher

import java.io.File
import java.time.Instant
import kotlin.io.path.createTempDirectory
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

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

    private val run = Run(Run.Kind.DOWNLOAD, Instant.EPOCH)

    @Test
    fun `the main button follows from what is installed`() {
        assertEquals(Situation.LOADING, State().situation)
        assertEquals(Situation.NOT_INSTALLED, situation(null))
        assertEquals(Situation.INSTALLED, situation(installed()))
        assertEquals(Situation.INSTALLED, situation(installed(discord = 353, module = 4)))
        assertEquals(Situation.OUTDATED, situation(installed(discord = 351)))
        assertEquals(Situation.OUTDATED, situation(installed(module = 2)))
        assertEquals(Situation.OUTDATED, situation(installed(module = null)))
    }

    @Test
    fun `an interrupted download is only worth a word without an app`() {
        assertEquals(Situation.INTERRUPTED, State(offer = offer, partialBytes = 1).situation)
        assertEquals(Situation.INSTALLED, State(installed(), offer, partialBytes = 1).situation)
        assertEquals(Situation.READY, State(offer = offer, ready = ready(), partialBytes = 1).situation)
    }

    @Test
    fun `a finished run doesn't hide the state of the app`() {
        assertEquals(Situation.WORKING, State(offer = offer, run = run).situation)
        for (status in Run.Status.entries - Run.Status.RUNNING) {
            val state = State(offer = offer, run = run.copy(status = status))
            assertEquals(Situation.NOT_INSTALLED, state.situation)
            assertFalse(state.isBusy)
        }
        assertTrue(State(run = run).isBusy)
        assertTrue(State(task = Task.REMOVING).isBusy)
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
    fun `files from before a run aren't what it was about`() {
        val state = State(offer = offer, ready = ready())
        assertTrue(state.isPrepared)
        assertFalse(state.copy(ready = null).isPrepared)
        assertFalse(state.copy(run = run.copy(stage = Stage.VERIFYING)).isPrepared)
        assertTrue(state.copy(run = run.copy(stage = Stage.BUILDING)).isPrepared)
        assertFalse(state.copy(run = run.copy(kind = Run.Kind.LAUNCHER, stage = Stage.CONFIRMING)).isPrepared)
    }

    @Test
    fun `an installation counts even if nobody heard Android's answer`() {
        val savedAt = Instant.ofEpochSecond(100)
        fun at(seconds: Long, app: Installed = installed()) = app.copy(
            app = AppFacts("Veylcord", "app", savedAt, Instant.ofEpochSecond(seconds), 1, emptyList(), null, 28, 36),
        )
        assertTrue(ready().isIn(at(101), savedAt))
        // The same versions were there before, and are about to be installed again.
        assertFalse(ready().isIn(at(99), savedAt))
        assertFalse(ready(353).isIn(at(101), savedAt))
        assertFalse(ready().isIn(at(101, installed(module = 2)), savedAt))
        assertFalse(ready().isIn(at(101, installed(ours = false)), savedAt))
        assertFalse(ready().isIn(null, savedAt))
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
