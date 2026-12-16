package app.veylcord.launcher

import java.time.Instant
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class RunTest {
    private val run = Run(Run.Kind.DOWNLOAD, Instant.EPOCH)
    private val half = Measure.Part(50, 100)

    private fun progress(run: Run) = run.kind.stages.map(run::progressOf)

    @Test
    fun `a stage is only done after it`() {
        assertEquals(StageProgress.CURRENT, progress(run).first())
        assertTrue(progress(run).drop(1).all { it == StageProgress.PENDING })

        val building = run.copy(stage = Stage.BUILDING, skipped = setOf(Stage.CONNECTING, Stage.DOWNLOADING))
        val (done, skipped, current, pending) =
            listOf(StageProgress.DONE, StageProgress.SKIPPED, StageProgress.CURRENT, StageProgress.PENDING)
        assertEquals(listOf(done, skipped, skipped, done, current, pending, pending), progress(building))
        assertEquals(StageProgress.FAILED, building.copy(status = Run.Status.FAILED).progressOf(Stage.BUILDING))
        assertEquals(StageProgress.STOPPED, building.copy(status = Run.Status.STOPPED).progressOf(Stage.BUILDING))
    }

    /** Android's answer comes last, so nothing before it may look like success. */
    @Test
    fun `only the end is the end`() {
        for (stage in Stage.entries) {
            val current = run.copy(stage = stage)
            assertEquals(StageProgress.CURRENT, current.progressOf(stage))
            assertFalse(current.blades.all { it == 1f }, stage.name)
        }
        val done = run.copy(stage = Stage.COMPLETED, status = Run.Status.DONE)
        assertTrue(progress(done).all { it == StageProgress.DONE })
        assertEquals(listOf<Float?>(1f, 1f, 1f, 1f), done.blades)
    }

    @Test
    fun `each blade has its own part of the work`() {
        assertEquals(listOf(null, 0f, 0f, 0f), run.blades)
        assertEquals(listOf<Float?>(0.5f, 0f, 0f, 0f), run.copy(stage = Stage.DOWNLOADING, measure = half).blades)
        assertEquals(listOf<Float?>(1f, 0.5f, 0f, 0f), run.copy(stage = Stage.VERIFYING, measure = half).blades)
        assertEquals(listOf(1f, 1f, null, 0f), run.copy(stage = Stage.BUILDING).blades)
        assertEquals(listOf(1f, 1f, 1f, null), run.copy(stage = Stage.CONFIRMING).blades)
        // Nothing moves anymore after a failure.
        val failed = run.copy(stage = Stage.CONFIRMING, status = Run.Status.FAILED)
        assertEquals(listOf<Float?>(1f, 1f, 1f, 0f), failed.blades)
    }

    @Test
    fun `every kind ends with the app`() {
        for (kind in Run.Kind.entries) {
            assertEquals(kind.stages.sorted(), kind.stages)
            assertEquals(Stage.COMPLETED, kind.stages.last())
        }
    }

    @Test
    fun `the patch engine can't be stopped`() {
        assertTrue(run.canCancel)
        assertFalse(run.copy(stage = Stage.BUILDING, operation = Operation.Patching).canCancel)
        assertTrue(run.copy(stage = Stage.BUILDING, operation = Operation.HandingOver).canCancel)
        assertFalse(run.copy(status = Run.Status.DONE).canCancel)
        assertFalse(run.copy(isStopping = true).canCancel)
    }

    @Test
    fun `files only count as verified after the check`() {
        assertEquals(Verification.PENDING, run.copy(stage = Stage.DOWNLOADING).verification)
        val verifying = run.copy(stage = Stage.VERIFYING)
        assertEquals(Verification.RUNNING, verifying.verification)
        assertEquals(Verification.PENDING, verifying.copy(status = Run.Status.STOPPED).verification)
        assertEquals(Verification.PASSED, run.copy(stage = Stage.BUILDING).verification)
        val failure = Failure(Problem.DOWNLOAD_INVALID, "")
        assertEquals(Verification.REFUSED, verifying.copy(status = Run.Status.FAILED, failure = failure).verification)
    }

    @Test
    fun `numbers stay between nothing and everything`() {
        assertEquals(0.5f, half.fraction)
        assertEquals(0f, Measure.Part(5, 0).fraction)
        assertEquals(1f, Measure.Part(7, 5).fraction)
        assertEquals(0.25f, Measure.Steps(2, 8).fraction)
        assertEquals(0.3125f, Measure.Steps(2, 8, within = 0.5f).fraction)
        assertEquals(1f, Measure.Steps(8, 8, within = 1f).fraction)
    }

    @Test
    fun `the time that is left needs a size and a speed`() {
        val transfer = Transfer("base.apk", 1, 4, "example.com", bytes = 100, total = 400, speed = 100)
        assertEquals(3, transfer.remainingSeconds)
        assertEquals(4, transfer.copy(speed = 99).remainingSeconds)
        assertEquals(0, transfer.copy(bytes = 400).remainingSeconds)
        assertNull(transfer.copy(total = null).remainingSeconds)
        assertNull(transfer.copy(total = null).measure)
        assertNull(transfer.copy(speed = null).remainingSeconds)
        assertNull(transfer.copy(speed = 0).remainingSeconds)
    }

    @Test
    fun `the speed is that of the last seconds`() {
        var time = 0L
        val meter = SpeedMeter { time }
        assertNull(meter.add(0))
        time = 500
        assertNull(meter.add(1_000))
        time = 1_000
        assertEquals(2_000, meter.add(2_000))

        // Ten times as fast from here on, which shows completely after four seconds.
        var bytes = 2_000L
        repeat(20) {
            time += 250
            bytes += 5_000
            meter.add(bytes)
        }
        time += 250
        assertEquals(20_000, meter.add(bytes + 5_000))

        // It started over.
        assertNull(meter.add(0))
        time += 1_000
        assertEquals(700, meter.add(700))
        meter.reset()
        assertNull(meter.add(800))
    }
}
