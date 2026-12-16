package app.veylcord.launcher

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentSender
import android.content.pm.PackageInstaller
import android.os.Build
import android.util.Log
import java.io.File
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import kotlin.random.Random
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runInterruptible

/** Installs and removes apps. Android asks the user each time. */
internal class Installer(private val context: Context) {
    private val packageInstaller get() = context.packageManager.packageInstaller

    /**
     * Returns once Android is done. Fails with a [ProblemException] if it didn't install [apks].
     *
     * [onCopied] gets how many bytes Android has, and how many there are. [onWaiting] runs when it has everything,
     * and [onAsking] when it asks the user.
     */
    suspend fun install(
        packageName: String,
        apks: List<File>,
        onCopied: (Long, Long) -> Unit,
        onWaiting: () -> Unit,
        onAsking: () -> Unit,
    ) {
        val size = apks.sumOf { it.length() }
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(packageName)
            setSize(size)
        }
        // Android keeps a copy of the files for each question that nobody has answered yet.
        for (old in packageInstaller.mySessions) runCatching { packageInstaller.abandonSession(old.sessionId) }
        val id = try {
            packageInstaller.createSession(params)
        } catch (e: IOException) {
            throw ProblemException(Problem.NO_SPACE, e.message, e)
        }

        var committed = false
        try {
            val result = packageInstaller.openSession(id).use { session ->
                runInterruptible(Dispatchers.IO) {
                    var written = 0L
                    for (apk in apks) {
                        session.write(apk) { onCopied(written + it, size) }
                        written += apk.length()
                    }
                }
                onWaiting()
                InstallResults.request(context, onAsking) {
                    session.commit(it)
                    committed = true
                }
            }
            result.check()
        } catch (e: Throwable) {
            // Android drops a session on its own once it's done with it.
            if (!committed || e !is ProblemException) runCatching { packageInstaller.abandonSession(id) }
            throw e
        }
    }

    suspend fun remove(packageName: String) {
        val result = InstallResults.request(context, {}) { packageInstaller.uninstall(packageName, it) }
        if (result.status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            throw ProblemException(Problem.INSTALL_ABORTED, result.message)
        }
        if (result.status != PackageInstaller.STATUS_SUCCESS) {
            throw ProblemException(Problem.REMOVE_FAILED, result.message)
        }
    }

    private fun PackageInstaller.Session.write(apk: File, onProgress: (Long) -> Unit) {
        openWrite(apk.name, 0, apk.length()).use { output ->
            apk.inputStream().use { it.copyTo(output::write, onProgress) }
            fsync(output)
        }
    }

    private fun InstallResults.Result.check() {
        val problem = when (status) {
            PackageInstaller.STATUS_SUCCESS -> return
            PackageInstaller.STATUS_FAILURE_ABORTED -> Problem.INSTALL_ABORTED
            PackageInstaller.STATUS_FAILURE_BLOCKED -> Problem.INSTALL_BLOCKED
            PackageInstaller.STATUS_FAILURE_CONFLICT -> Problem.INSTALL_CONFLICT
            PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> Problem.INSTALL_INCOMPATIBLE
            PackageInstaller.STATUS_FAILURE_STORAGE -> Problem.NO_SPACE
            else -> Problem.INSTALL_FAILED
        }
        throw ProblemException(problem, "Android: $status ${message.orEmpty()}")
    }
}

/** Matches Android's answers, which [InstallReceiver] gets, with the requests that wait for them. */
internal object InstallResults {
    data class Result(val status: Int, val message: String?)

    private class Request(val onAsking: () -> Unit) {
        val result = CompletableDeferred<Result>()
        var question: Intent? = null
    }

    /** Doesn't start at 1, as there can still be answers to requests from before the launcher was closed. */
    private val nextId = AtomicInteger(Random.nextInt())
    private val waiting = ConcurrentHashMap<Int, Request>()

    /** Makes a request with [send], and waits for its result. [onAsking] runs when Android asks the user. */
    suspend fun request(context: Context, onAsking: () -> Unit, send: (IntentSender) -> Unit): Result {
        val id = nextId.incrementAndGet()
        val intent = Intent(context, InstallReceiver::class.java).putExtra(EXTRA_ID, id)
        // Android adds the result to the intent, so it has to be mutable. It names its receiver, so it's still safe.
        val mutable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
        val pending = PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT or mutable)

        val request = Request(onAsking)
        waiting[id] = request
        try {
            send(pending.intentSender)
            return request.result.await()
        } finally {
            waiting.remove(id)
        }
    }

    /** Takes Android's answer. Nobody waits for it anymore if the user stopped the launcher's work. */
    fun receive(context: Context, answer: Intent) {
        val request = waiting[answer.getIntExtra(EXTRA_ID, 0)] ?: return
        val status = answer.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            request.question = answer.question ?: return
            request.onAsking()
            showQuestion(context)
        } else {
            request.result.complete(Result(status, answer.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)))
        }
    }

    /**
     * Shows Android's own question to the user. Also again, as Android leaves it out when the launcher is in the
     * background, and the user can lose it behind other apps.
     */
    fun showQuestion(context: Context) {
        val question = waiting.values.firstNotNullOfOrNull { it.question } ?: return
        try {
            context.startActivity(Intent(question).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: RuntimeException) {
            // It's still there for the next try.
            Log.w("Veylcord", "Android's question can't be shown", e)
        }
    }

    @Suppress("DEPRECATION")
    private val Intent.question: Intent?
        get() =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
            } else {
                getParcelableExtra(Intent.EXTRA_INTENT)
            }

    private const val EXTRA_ID = "app.veylcord.launcher.ID"
}

class InstallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = InstallResults.receive(context, intent)
}
