package app.veylcord.launcher

import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.system.Os
import android.util.Log
import app.reseam.sdk.ReseamAndroidHost
import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.runInterruptible
import kotlinx.coroutines.withContext

/** A modded Discord that the launcher can make. */
internal data class Offer(val discord: DiscordVersion, val moduleName: String, val moduleCode: Long)

internal data class State(
    val installed: Installed? = null,
    /** What the launcher can make without an update. Null until the first look. */
    val offer: Offer? = null,
    val ready: ReadyInstall? = null,
    val update: Update? = null,
    val work: Work? = null,
    val failure: Failure? = null,
    /** Whether the user asked for updates, and there were none. */
    val upToDate: Boolean = false,
    /** How much space the kept downloads take. */
    val downloadedBytes: Long = 0,
    /** Veylcord's latest changes, the newest first. */
    val changes: List<Change> = emptyList(),
) {
    /** What the main button installs. An update is only downloaded after that. */
    val target: Offer?
        get() = (update as? Update.Parts)?.run { Offer(discord, versionName, versionCode) } ?: offer

    /** Whether Android would refuse [ready] as an update of what is installed. */
    val needsRemoval: Boolean
        get() = ready != null && installed != null && (!installed.ours || installed.discord.code > ready.versionCode)

    val situation: Situation
        get() {
            val target = target
            return when {
                work != null -> Situation.WORKING
                target == null -> Situation.LOADING
                ready != null -> if (needsRemoval) Situation.NEEDS_REMOVAL else Situation.READY
                installed == null -> Situation.NOT_INSTALLED
                installed.discord.code < target.discord.code -> Situation.OUTDATED
                (installed.module?.versionCode ?: 0) < target.moduleCode -> Situation.OUTDATED
                else -> Situation.INSTALLED
            }
        }
}

/** What the screen is about, and so what its main button does. */
internal enum class Situation {
    LOADING,
    WORKING,
    NOT_INSTALLED,

    /** A modded Discord waits to be installed. */
    READY,

    /** Same, but the installed one has to go first. */
    NEEDS_REMOVAL,

    /** There is a newer Discord or a newer Veylcord. */
    OUTDATED,
    INSTALLED,
}

/** What the launcher is doing. */
internal data class Work(
    val step: Step,
    /** From 0 to 1, or null if it can't tell. */
    val progress: Float? = null,
    val download: DownloadProgress? = null,
) {
    enum class Step { CHECKING, UPDATING, DOWNLOADING, READING, PATCHING, REMOVING, INSTALLING }

    /** The patch engine can't stop halfway. */
    val canCancel get() = step != Step.PATCHING
}

internal data class Failure(val problem: Problem, val details: String)

/**
 * Does the launcher's work, one thing at a time.
 * It belongs to the process and not to the activity, so it goes on when the screen rotates.
 */
internal class LauncherModel(private val context: Context) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val installer = Installer(context)
    private val key = SigningKey(File(context.filesDir, "key"))
    private val readyStore = ReadyStore(File(context.filesDir, "prepared"))
    private val downloads = DiscordDownload(File(context.cacheDir, "discord"))
    private val workDirectory = File(context.cacheDir, "work")
    private val ownCertificate by lazy(::readOwnCertificate)
    private val parts by lazy(::openParts)

    private val _state = MutableStateFlow(State())
    val state: StateFlow<State> = _state.asStateFlow()

    private var job: Job? = null
    private var lastCheck: Long? = null

    val canUpdate = BuildConfig.REPOSITORY.isNotEmpty()

    /** Looks at what is installed. The user may have changed something outside of the launcher. */
    fun refresh() {
        scope.launch {
            readState()
            val now = SystemClock.elapsedRealtime()
            if (!canUpdate || lastCheck?.let { now - it < CHECK_INTERVAL } == true) return@launch
            lastCheck = now
            // Nobody asked for this, so it neither keeps the user waiting nor reports problems.
            quietly { findUpdate().let { found -> _state.update { it.copy(update = found) } } }
            quietly {
                val changes = onIo { ::openHttps.fetchChanges(BuildConfig.REPOSITORY) }
                _state.update { it.copy(changes = changes) }
            }
        }
    }

    /** Downloads Discord, puts the newest Veylcord into it, and installs it. Also updates and repairs. */
    fun install() = work {
        (_state.value.update as? Update.Parts)?.let { update ->
            step(Work.Step.UPDATING, 0f)
            onIo { parts.download(update) { step(Work.Step.UPDATING, it) } }
            _state.update { it.copy(update = null) }
            readState()
        }
        step(Work.Step.DOWNLOADING)
        val parts = onIo(parts::current)
        val apks = onIo { downloads.get(parts.discord, ABIS) { step(Work.Step.DOWNLOADING, it.fraction, it) } }
        build(parts, apks)
        installIfPossible()
    }

    /** Same as [install], with original Discord files of the user. */
    fun installFiles(uris: List<Uri>) = work {
        step(Work.Step.READING)
        val parts = onIo(parts::current)
        build(parts, onIo { pickedApks(uris, context, emptyWorkDirectory(), parts.discord) })
        installIfPossible()
    }

    /** Installs what [build] made. Removes the old one first if Android wouldn't replace it. */
    fun installReady() = work {
        readState()
        if (_state.value.needsRemoval) {
            step(Work.Step.REMOVING)
            installer.remove(VEYLCORD_PACKAGE)
            readState()
        }
        installIfPossible()
    }

    fun discardReady() = work {
        withContext(Dispatchers.IO) { readyStore.clear() }
    }

    fun uninstall() = work {
        step(Work.Step.REMOVING)
        installer.remove(VEYLCORD_PACKAGE)
    }

    fun clearDownloads() = work {
        withContext(Dispatchers.IO) { downloads.clear() }
    }

    fun checkForUpdates() = work {
        step(Work.Step.CHECKING)
        val found = findUpdate()
        _state.update { it.copy(update = found, upToDate = found == null) }
    }

    fun updateLauncher() {
        val update = _state.value.update as? Update.Launcher ?: return
        work {
            step(Work.Step.UPDATING, 0f)
            val apk = File(emptyWorkDirectory(), Release.LAUNCHER)
            onIo {
                ::openHttps.download(update.file, apk) { step(Work.Step.UPDATING, it.toFloat() / update.file.size) }
                checkUpdate(apk, context.packageName, update.versionCode, ownCertificate)
            }
            step(Work.Step.INSTALLING)
            // Android closes the launcher to replace it.
            installer.install(context.packageName, listOf(apk))
        }
    }

    /** Stops waiting for Android or the network. Nothing that is already installed changes. */
    fun cancel() {
        if (_state.value.work?.canCancel == true) job?.cancel()
    }

    fun dismissFailure() = _state.update { it.copy(failure = null) }

    private suspend fun findUpdate(): Update? = onIo {
        findUpdate(
            ::openHttps.fetchRelease(BuildConfig.REPOSITORY),
            parts.current().moduleInfo.versionCode,
            BuildConfig.VERSION_CODE.toLong(),
            ownCertificate,
        )
    }

    private suspend fun build(parts: Parts, discord: List<File>) {
        step(Work.Step.PATCHING, 0f)
        onIo {
            val size = discord.sumOf { it.length() }
            val space = context.filesDir.usableSpace
            if (space < size * COPIES + SPARE_BYTES) throw ProblemException(Problem.NO_SPACE, "$space bytes are free")

            val apks = patch(discord, parts, key, ABIS, readyStore.prepare()) { step(Work.Step.PATCHING, it) }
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

    /** Leaves the decision to the user if the old one has to be removed, as that signs them out. */
    private suspend fun installIfPossible() {
        val state = _state.value
        val ready = state.ready ?: return
        if (state.needsRemoval) return
        step(Work.Step.INSTALLING)
        installer.install(VEYLCORD_PACKAGE, readyStore.files(ready))
        withContext(Dispatchers.IO) { readyStore.clear() }
    }

    private fun work(block: suspend () -> Unit) {
        if (job?.isActive == true) return
        _state.update { it.copy(failure = null, upToDate = false) }
        job = scope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // Interrupted work can fail with any exception.
                ensureActive()
                Log.w(TAG, "Something failed", e)
                _state.update { it.copy(failure = e.toFailure()) }
            } finally {
                withContext(NonCancellable) {
                    withContext(Dispatchers.IO) {
                        workDirectory.deleteRecursively()
                        if (readyStore.load() == null) readyStore.clear()
                    }
                    readState()
                    _state.update { it.copy(work = null) }
                }
            }
        }
    }

    private suspend fun quietly(block: suspend () -> Unit) {
        try {
            block()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.i(TAG, "Couldn't look for news", e)
        }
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
        val ready = readyStore.load()
        val downloadedBytes = downloads.size()
        _state.update {
            it.copy(installed = installed, offer = offer, ready = ready, downloadedBytes = downloadedBytes)
        }
    }

    private fun step(step: Work.Step, progress: Float? = null, download: DownloadProgress? = null) =
        _state.update { it.copy(work = Work(step, progress, download)) }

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
            openAsset = context.assets::open,
        )
    }

    private fun readOwnCertificate(): String {
        val info = context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
        return sha256(info.signingInfo!!.apkContentsSigners.single().toByteArray())
    }

    private fun Exception.toFailure(): Failure {
        val problem = (this as? ProblemException)?.problem ?: Problem.UNEXPECTED
        val details = generateSequence<Throwable>(this) { it.cause }.joinToString("\n") {
            if (it is ProblemException) it.message.orEmpty() else it.toString()
        }
        return Failure(problem, details)
    }

    private companion object {
        const val TAG = "Veylcord"
        const val CHECK_INTERVAL = 15 * 60 * 1000L
        const val SPARE_BYTES = 64L * 1024 * 1024

        /** How often Discord is on the disk at once: the engine's working copy, the result, and Android's copy of it. */
        const val COPIES = 3

        val ABIS: List<String> = Build.SUPPORTED_ABIS.toList()
    }
}

internal val DownloadProgress.fraction: Float get() = bytes.toFloat() / totalBytes
