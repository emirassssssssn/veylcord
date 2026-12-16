package app.veylcord.launcher

import android.content.Context
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.system.Os
import android.util.Log
import app.reseam.sdk.ReseamAndroidHost
import java.io.File
import java.time.Instant
import java.util.concurrent.Executors
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.runInterruptible
import kotlinx.coroutines.withContext

/**
 * Does the launcher's work, one thing at a time.
 * It belongs to the process and not to an activity, so it goes on when the user leaves a screen or turns the phone.
 */
internal class LauncherModel(private val context: Context) {
    val preferences = Preferences(context.getSharedPreferences("settings", Context.MODE_PRIVATE))
    val journal = Journal(File(context.filesDir, "log.txt"), Executors.newSingleThreadExecutor())
    val canUpdate = BuildConfig.REPOSITORY.isNotEmpty()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val connections = Connections()
    private val installer = Installer(context)
    private val key = SigningKey(File(context.filesDir, "key"))
    private val readyStore = ReadyStore(File(context.filesDir, "prepared"))
    private val downloads = DiscordDownload(File(context.cacheDir, "discord"), open = connections)
    private val workDirectory = File(context.cacheDir, "work")
    private val ownCertificate by lazy(::readOwnCertificate)
    private val parts by lazy(::openParts)

    private val _state = MutableStateFlow(State(check = Check(at = preferences.checkedAt)))
    val state: StateFlow<State> = _state.asStateFlow()

    private var job: Job? = null
    private var checkJob: Job? = null
    private var lastCheck: Long? = null
    private var pickedFiles = emptyList<Uri>()

    private val speed = SpeedMeter(SystemClock::elapsedRealtime)

    /** When the screen last got numbers, and when there was something to count. */
    @Volatile private var shownAt = 0L
    @Volatile private var receivedAt = 0L

    /** Whether the phone's connection costs money for each megabyte, as far as Android knows. */
    val isMetered: Boolean
        get() = context.getSystemService(ConnectivityManager::class.java).isActiveNetworkMetered

    /** Where the downloads are, for the details of a download. */
    val downloadDirectory: String
        get() = _state.value.target?.let { downloads.directoryOf(it.discord).path }.orEmpty()

    /** Looks at what is installed. The user may have changed something outside of the launcher. */
    fun refresh() {
        scope.launch { readState() }
        val now = SystemClock.elapsedRealtime()
        if (preferences.checkOnOpen && lastCheck?.let { now - it < CHECK_INTERVAL } != true) checkForUpdates()
    }

    fun checkForUpdates() {
        if (!canUpdate || checkJob?.isActive == true) return
        lastCheck = SystemClock.elapsedRealtime()
        _state.update { it.copy(check = it.check.copy(isRunning = true, failure = null)) }
        checkJob = scope.launch {
            launch { loadNews() }
            val check = try {
                val (update, hasRelease) = findUpdate()
                // An installation that started in the meantime may have used the update already.
                if (_state.value.run?.isRunning == true) lastCheck = null
                else _state.update { it.copy(update = update) }
                journal.add("Update check: ${update?.versionName ?: if (hasRelease) "up to date" else "no release yet"}")
                readState()
                val now = Instant.now()
                preferences.checkedAt = now
                Check(at = now, hasRelease = hasRelease)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.i(TAG, "Couldn't look for updates", e)
                // The next look at the launcher tries again.
                lastCheck = null
                val failure = e.toFailure()
                journal.add("Update check failed: ${failure.details}")
                Check(at = preferences.checkedAt, failure = failure)
            }
            _state.update { it.copy(check = check) }
        }
    }

    /** Looks for an update without changing anything on the screen. */
    suspend fun findUpdateQuietly(): Update? = findUpdate().first

    /** Downloads Discord, puts the newest Veylcord into it, and installs it. Also updates and repairs. */
    fun install() = run(Run(Run.Kind.DOWNLOAD, Instant.now())) {
        val update = _state.value.update as? Update.Parts
        val version = update?.discord ?: onIo(parts::current).discord
        val extraFiles = if (update == null) 0 else 2
        val extraBytes = update?.size ?: 0
        val plan = onIo {
            downloads.plan(version, ABIS, preferences.tries) { report(it, extraFiles, extraBytes) }
        }

        if (update == null && plan.isComplete) {
            change { it.copy(skipped = setOf(Stage.CONNECTING, Stage.DOWNLOADING)) }
        } else {
            enter(Stage.CONNECTING, Operation.Connecting(hostOf(update?.module?.url ?: Discord.MIRRORS.first())))
            onIo(plan::connect)

            enter(Stage.DOWNLOADING, Operation.Receiving)
            watchingSpeed {
                if (update != null) {
                    val files = plan.missingCount + extraFiles
                    download(update, files, plan.kept, plan.total?.let { it + extraBytes })
                }
                onIo(plan::download)
            }
            enter(Stage.VERIFYING)
            onIo(plan::verify)
        }
        build(onIo(parts::current), plan.files)
        handOver()
    }

    /** Same as [install], with original Discord files of the user. */
    fun installFiles(uris: List<Uri>) {
        pickedFiles = uris
        run(Run(Run.Kind.FILES, Instant.now())) {
            enter(Stage.PREPARING, Operation.ReadingFiles)
            val parts = onIo(parts::current)
            val files = onIo { copyPicked(uris, context, emptyWorkDirectory()) }
            enter(Stage.VERIFYING)
            val apks = onIo {
                checkedApks(files, parts.discord) { file, bytes, total ->
                    change { it.copy(operation = Operation.Verifying(file), measure = Measure.Part(bytes, total)) }
                }
            }
            build(parts, apks)
            handOver()
        }
    }

    /** Installs what an earlier run made. Removes the old app first if Android wouldn't replace it. */
    fun installReady() {
        // The stages that are done stay on the screen.
        val earlier = _state.value.run?.takeIf { it.stage >= Stage.BUILDING && it.kind != Run.Kind.LAUNCHER }
        val run = earlier?.copy(stage = Stage.BUILDING, status = Run.Status.RUNNING, failure = null, measure = null)
        run(run ?: Run(Run.Kind.READY, Instant.now())) {
            readState()
            if (_state.value.needsRemoval) {
                enter(Stage.BUILDING, Operation.AskingToRemove)
                installer.remove(VEYLCORD_PACKAGE)
                readState()
            }
            handOver()
        }
    }

    fun updateLauncher() {
        val update = _state.value.update as? Update.Launcher ?: return
        run(Run(Run.Kind.LAUNCHER, Instant.now())) {
            val apk = File(emptyWorkDirectory(), Release.LAUNCHER)
            val host = hostOf(update.file.url)
            enter(Stage.CONNECTING, Operation.Connecting(host))
            watchingSpeed {
                onIo {
                    retrying(host) {
                        connections.download(update.file, apk) { bytes ->
                            if (_state.value.run?.stage == Stage.CONNECTING) enter(Stage.DOWNLOADING)
                            show(Transfer(Release.LAUNCHER, 1, 1, host, bytes, update.file.size))
                        }
                    }
                }
            }
            enter(Stage.VERIFYING, Operation.Verifying(Release.LAUNCHER))
            onIo { checkUpdate(apk, context.packageName, update.versionCode, ownCertificate) }
            enter(Stage.BUILDING, Operation.HandingOver)
            // Android closes the launcher to replace it.
            install(context.packageName, listOf(apk))
        }
    }

    /** Does again what didn't work the last time, with as little repeated as possible. */
    fun retry() {
        val state = _state.value
        when {
            // A later check may have found that there is nothing to update anymore.
            state.run?.kind == Run.Kind.LAUNCHER -> if (state.update is Update.Launcher) updateLauncher() else leaveRun()
            state.isPrepared -> installReady()
            state.run?.kind == Run.Kind.FILES -> installFiles(pickedFiles)
            else -> install()
        }
    }

    /** Stops waiting for Android or the network. Nothing that is already installed changes. */
    fun cancel() {
        val state = _state.value
        if (state.run?.canCancel != true && state.task != Task.REMOVING) return
        change { it.copy(isStopping = true) }
        connections.cancel()
        job?.cancel()
    }

    /** The user has seen how the last installation ended. */
    fun leaveRun() = _state.update { if (it.run?.isRunning == true) it else it.copy(run = null) }

    fun showQuestion() = InstallResults.showQuestion(context)

    fun discardReady() = task(Task.CLEARING) {
        withContext(Dispatchers.IO) { readyStore.clear() }
        leaveRun()
    }

    fun uninstall() = task(Task.REMOVING) {
        // How the last installation went doesn't matter anymore.
        leaveRun()
        journal.add("Asking Android to remove Veylcord")
        installer.remove(VEYLCORD_PACKAGE)
        journal.add("Removed")
    }

    fun clearDownloads() = task(Task.CLEARING) {
        withContext(Dispatchers.IO) { downloads.clear() }
        journal.add("Deleted the downloads")
    }

    fun dismissFailure() = _state.update { it.copy(failure = null) }

    private suspend fun findUpdate(): Pair<Update?, Boolean> = onIo {
        val release = https.fetchRelease(BuildConfig.REPOSITORY)
        val update = release?.let {
            findUpdate(
                it,
                parts.current().moduleInfo.versionCode,
                BuildConfig.VERSION_CODE.toLong(),
                ownCertificate,
            )
        }
        update to (release != null)
    }

    /** What is new is only for reading. If it can't be loaded, that's no reason to call the check a failure. */
    private suspend fun loadNews() {
        _state.update { it.copy(news = it.news.copy(isLoading = true)) }
        val news = try {
            val notes = onIo { https.fetchNotes(BuildConfig.REPOSITORY) }
            News(notes = notes, changes = onIo { https.fetchChanges(BuildConfig.REPOSITORY) })
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.i(TAG, "Couldn't load the news", e)
            _state.value.news.copy(isLoading = false, hasFailed = true)
        }
        _state.update { it.copy(news = news) }
    }

    /** The numbers are of everything that the run downloads. [kept] is what is there of that already. */
    private suspend fun download(update: Update.Parts, files: Int, kept: Long, total: Long?) {
        val host = hostOf(update.module.url)
        onIo {
            retrying(host) {
                parts.download(update) { file, bytes ->
                    val number = if (file == PartsStore.MODULE) 1 else 2
                    show(Transfer(file, number, files, host, kept + bytes, total))
                }
            }
        }
        _state.update { it.copy(update = null) }
        readState()
    }

    /** Files of a release are small enough to start over if the connection breaks. Only for [onIo]. */
    private fun retrying(host: String, block: () -> Unit) {
        var failures = 0
        while (true) {
            try {
                return block()
            } catch (e: ProblemException) {
                if (e.problem != Problem.UPDATE_UNREACHABLE || ++failures >= preferences.tries) throw e
                speed.reset()
                change { it.copy(operation = Operation.Retrying(host, failures + 1, preferences.tries)) }
                Thread.sleep(failures * RETRY_PAUSE)
            }
        }
    }

    private suspend fun build(parts: Parts, discord: List<File>) {
        enter(Stage.BUILDING, Operation.Patching)
        onIo {
            // What is in there from an earlier run is out of date from now on, and takes space.
            val output = readyStore.prepare()
            val size = discord.sumOf { it.length() }
            val space = context.filesDir.usableSpace
            if (space < size * COPIES + SPARE_BYTES) throw ProblemException(Problem.NO_SPACE, "$space bytes are free")

            val apks = patch(discord, parts, key, ABIS, output) { step, steps ->
                // The last step is to give the result to Android.
                change { it.copy(measure = Measure.Steps(step, steps + 1)) }
            }
            readyStore.save(
                ReadyInstall(
                    versionName = parts.discord.name,
                    versionCode = parts.discord.code,
                    moduleVersionName = parts.moduleInfo.versionName.orEmpty(),
                    apks = apks.map { it.name },
                ),
            )
        }
        readState()
    }

    /** Leaves the decision to the user if the old app has to be removed, as that signs them out. */
    private suspend fun handOver(): Run.Status {
        val state = _state.value
        val ready = state.ready ?: throw ProblemException(Problem.UNEXPECTED, "The prepared files are gone")
        if (state.needsRemoval) return Run.Status.NEEDS_REMOVAL
        change { it.copy(operation = Operation.HandingOver) }
        val status = install(VEYLCORD_PACKAGE, readyStore.files(ready))
        withContext(Dispatchers.IO) { readyStore.clear() }
        return status
    }

    private suspend fun install(packageName: String, apks: List<File>): Run.Status {
        val patching = _state.value.run?.measure as? Measure.Steps
        installer.install(
            packageName,
            apks,
            onCopied = { bytes, size ->
                val copied = Measure.Part(bytes, size)
                val measure = patching?.run { Measure.Steps(total - 1, total, copied.fraction) } ?: copied
                throttled(bytes == size) { change { it.copy(measure = measure) } }
            },
            onWaiting = { enter(Stage.CONFIRMING, Operation.Waiting) },
            onAsking = { change { it.copy(operation = Operation.AskingToInstall) } },
        )
        enter(Stage.COMPLETED)
        return Run.Status.DONE
    }

    /** Puts what the download of Discord does into the numbers for the screen. */
    private fun report(event: DownloadEvent, extraFiles: Int, extraBytes: Long) {
        when (event) {
            is DownloadEvent.Checking -> change { it.copy(operation = Operation.CheckingKept(event.file)) }

            is DownloadEvent.Connecting -> change {
                // A file that didn't pass the check comes from another server once more.
                val stage = if (it.stage == Stage.VERIFYING) Stage.DOWNLOADING else it.stage
                it.copy(stage = stage, operation = Operation.Connecting(event.host))
            }

            is DownloadEvent.Retrying -> {
                speed.reset()
                change {
                    it.copy(
                        operation = event.run { Operation.Retrying(host, attempt, attempts) },
                        transfer = it.transfer?.copy(speed = null),
                    )
                }
                journal.add("The connection to ${event.host} broke, try ${event.attempt} of ${event.attempts}")
            }

            is DownloadEvent.Receiving -> show(
                Transfer(
                    event.file,
                    event.number + extraFiles,
                    event.count + extraFiles,
                    event.host,
                    event.bytes + extraBytes,
                    event.total?.let { it + extraBytes },
                ),
            )

            is DownloadEvent.Verifying -> change {
                it.copy(
                    stage = Stage.VERIFYING,
                    operation = Operation.Verifying(event.file),
                    measure = Measure.Part(event.bytes, event.total),
                )
            }
        }
    }

    /** Shows [transfer] with its speed. There are hundreds of these per second, which nobody could read. */
    private fun show(transfer: Transfer) {
        receivedAt = SystemClock.elapsedRealtime()
        val old = _state.value.run?.transfer
        throttled(transfer.bytes == transfer.total || transfer.file != old?.file) {
            val shown = transfer.copy(speed = speed.add(transfer.bytes))
            change { it.copy(operation = Operation.Receiving, transfer = shown, measure = shown.measure) }
        }
    }

    private inline fun throttled(always: Boolean, block: () -> Unit) {
        val now = SystemClock.elapsedRealtime()
        if (!always && now - shownAt < SHOW_INTERVAL) return
        shownAt = now
        block()
    }

    /** Takes the speed off the screen when nothing arrives anymore, as the last one would be wrong. */
    private suspend fun watchingSpeed(block: suspend () -> Unit) = coroutineScope {
        speed.reset()
        val watch = launch {
            while (true) {
                delay(STALL / 2)
                if (SystemClock.elapsedRealtime() - receivedAt < STALL) continue
                change { it.copy(transfer = it.transfer?.copy(speed = null)) }
            }
        }
        block()
        watch.cancel()
        change { it.copy(transfer = it.transfer?.copy(speed = null)) }
    }

    private fun enter(stage: Stage, operation: Operation = Operation.Starting) {
        journal.add(stage.name.lowercase().replaceFirstChar(Char::uppercase))
        change { it.copy(stage = stage, operation = operation, measure = null) }
    }

    private fun change(block: (Run) -> Run) = _state.update { it.copy(run = it.run?.let(block)) }

    /** Runs an installation, unless something else is going on. */
    private fun run(run: Run, block: suspend () -> Run.Status) {
        if (job?.isActive == true) return
        connections.reset()
        journal.add("Started an installation (${run.kind.name.lowercase()}), launcher ${BuildConfig.VERSION_NAME}")
        _state.update { it.copy(run = run, failure = null) }
        job = scope.launch {
            var status = Run.Status.STOPPED
            var failure: Failure? = null
            try {
                status = block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // Interrupted work can fail with any exception.
                ensureActive()
                Log.w(TAG, "The installation failed", e)
                failure = e.toFailure()
                // Saying no to Android's question isn't an error.
                if (failure.problem != Problem.INSTALL_ABORTED) status = Run.Status.FAILED
            } finally {
                journal.add(listOfNotNull("Ended: ${status.name.lowercase()}", failure?.describe()).joinToString(", "))
                cleanUp { it.copy(run = it.run?.copy(status = status, failure = failure, isStopping = false)) }
            }
        }
    }

    private fun task(task: Task, block: suspend () -> Unit) {
        if (job?.isActive == true) return
        _state.update { it.copy(task = task, failure = null) }
        job = scope.launch {
            var failure: Failure? = null
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w(TAG, "$task failed", e)
                // The user knows that they said no.
                failure = e.toFailure().takeIf { it.problem != Problem.INSTALL_ABORTED }
                failure?.let { journal.add("$task failed: ${it.describe()}") }
            } finally {
                cleanUp { it.copy(task = null, failure = failure) }
            }
        }
    }

    private suspend fun cleanUp(finish: (State) -> State) = withContext(NonCancellable) {
        withContext(Dispatchers.IO) {
            workDirectory.deleteRecursively()
            if (readyStore.load() == null) readyStore.clear()
        }
        readState()
        _state.update(finish)
    }

    private suspend fun readState() = withContext(Dispatchers.IO) {
        val installed = findInstalled(context.packageManager, key.certificate())
        val parts = try {
            parts.current()
        } catch (e: Exception) {
            Log.e(TAG, "The launcher's own files can't be used", e)
            _state.update { it.copy(failure = e.toFailure()) }
            return@withContext
        }
        val offer = parts.run { Offer(discord, moduleInfo.versionName.orEmpty(), moduleInfo.versionCode) }
        var ready = readyStore.load()
        if (ready?.isIn(installed, readyStore.savedAt) == true) {
            if (!_state.value.isBusy) readyStore.clear()
            ready = null
        }
        val discord = (_state.value.update as? Update.Parts)?.discord ?: offer.discord
        val downloadedBytes = downloads.size()
        val partialBytes = downloads.partialSize(discord)
        val hasDiscord = runCatching { downloads.isComplete(discord, ABIS) }.getOrDefault(false)
        _state.update {
            it.copy(
                installed = installed,
                offer = offer,
                ready = ready,
                downloadedBytes = downloadedBytes,
                partialBytes = partialBytes,
                hasDiscord = hasDiscord,
            )
        }
    }

    private fun emptyWorkDirectory(): File = workDirectory.apply {
        deleteRecursively()
        mkdirs()
    }

    /** Runs blocking work that a cancellation can interrupt. */
    private suspend fun <T> onIo(block: () -> T): T = runInterruptible(Dispatchers.IO, block)

    private fun openParts(): PartsStore {
        // The engine's temporary files go here. Older Android versions would send them to a folder that apps can't use.
        Os.setenv("TMPDIR", context.cacheDir.path, true)
        ReseamAndroidHost.setClassLoader(context.classLoader)

        // From version 1.0, which changed the original Discord.
        listOf("module", "ready").forEach { File(context.filesDir, it).deleteRecursively() }

        val launcher = context.packageManager.getPackageInfo(context.packageName, 0)
        return PartsStore(
            directory = File(context.filesDir, "parts"),
            certificate = ownCertificate,
            stamp = "${launcher.longVersionCode} ${launcher.lastUpdateTime}",
            open = connections,
            openAsset = context.assets::open,
        )
    }

    private fun readOwnCertificate(): String {
        val info = context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
        return sha256(info.signingInfo!!.apkContentsSigners.single().toByteArray())
    }

    private companion object {
        const val TAG = "Veylcord"
        const val CHECK_INTERVAL = 15 * 60 * 1000L
        const val SHOW_INTERVAL = 100L
        const val STALL = 3_000L
        const val RETRY_PAUSE = 1_500L
        const val SPARE_BYTES = 64L * 1024 * 1024

        /** How often Discord is on the disk at once: the engine's working copy, the result, and Android's copy of it. */
        const val COPIES = 3

        val ABIS: List<String> = Build.SUPPORTED_ABIS.toList()
    }
}

internal fun Exception.toFailure(): Failure {
    val problem = (this as? ProblemException)?.problem ?: Problem.UNEXPECTED
    // With the other servers that were tried.
    val all = listOf<Throwable>(this) + suppressed
    val details = all.flatMap { failure -> generateSequence(failure) { it.cause } }.map {
        if (it is ProblemException) it.message.orEmpty() else it.toString()
    }
    return Failure(problem, withoutSecrets(details.filter(String::isNotBlank).distinct().joinToString("\n")))
}

private fun Failure.describe() = "$problem, $details"
