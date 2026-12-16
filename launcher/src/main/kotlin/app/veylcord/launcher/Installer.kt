package app.veylcord.launcher

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentSender
import android.content.pm.PackageInstaller
import android.os.Build
import java.io.File
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Installs and removes apps. Android asks the user each time. */
internal class Installer(private val context: Context) {
    private val packageInstaller get() = context.packageManager.packageInstaller

    /** Returns once Android is done. Fails with a [ProblemException] if it didn't install [apks]. */
    suspend fun install(packageName: String, apks: List<File>) {
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(packageName)
            setSize(apks.sumOf { it.length() })
        }
        val id = try {
            packageInstaller.createSession(params)
        } catch (e: IOException) {
            throw ProblemException(Problem.NO_SPACE, e.message, e)
        }

        var committed = false
        try {
            val result = packageInstaller.openSession(id).use { session ->
                withContext(Dispatchers.IO) { apks.forEach { session.write(it) } }
                InstallResults.request(context) {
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
        val result = InstallResults.request(context) { packageInstaller.uninstall(packageName, it) }
        if (result.status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            throw ProblemException(Problem.INSTALL_ABORTED, result.message)
        }
        if (result.status != PackageInstaller.STATUS_SUCCESS) {
            throw ProblemException(Problem.REMOVE_FAILED, result.message)
        }
    }

    private fun PackageInstaller.Session.write(apk: File) {
        openWrite(apk.name, 0, apk.length()).use { output ->
            apk.inputStream().use { it.copyTo(output) }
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

    private val nextId = AtomicInteger()
    private val waiting = ConcurrentHashMap<Int, CompletableDeferred<Result>>()

    /** Makes a request with [send], and waits for its result. */
    suspend fun request(context: Context, send: (IntentSender) -> Unit): Result {
        val id = nextId.incrementAndGet()
        val intent = Intent(context, InstallReceiver::class.java).putExtra(EXTRA_ID, id)
        // Android adds the result to the intent, so it has to be mutable. It names its receiver, so it's still safe.
        val mutable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
        val pending = PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT or mutable)

        val result = CompletableDeferred<Result>()
        waiting[id] = result
        try {
            send(pending.intentSender)
            return result.await()
        } finally {
            waiting.remove(id)
        }
    }

    /** Returns whether someone still waits for the result of [intent]. */
    fun isWaiting(intent: Intent) = waiting.containsKey(intent.getIntExtra(EXTRA_ID, 0))

    fun finish(intent: Intent, result: Result) {
        waiting[intent.getIntExtra(EXTRA_ID, 0)]?.complete(result)
    }

    private const val EXTRA_ID = "app.veylcord.launcher.ID"
}

class InstallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (!InstallResults.isWaiting(intent)) return

        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            // Android's own question to the user.
            val question = intent.parcelable(Intent.EXTRA_INTENT) ?: return
            context.startActivity(question.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            return
        }
        val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
        InstallResults.finish(intent, InstallResults.Result(status, message))
    }

    @Suppress("DEPRECATION")
    private fun Intent.parcelable(name: String): Intent? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) getParcelableExtra(name, Intent::class.java)
        else getParcelableExtra(name)
}
