package app.veylcord.launcher

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import app.veylcord.launcher.ui.UpdatesActivity
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Looks for updates once a day, and tells the user about new ones. Only if they turned that on. */
class UpdateJob : JobService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    override fun onStartJob(parameters: JobParameters): Boolean {
        val model = (application as LauncherApp).model
        scope.launch {
            try {
                val update = model.findUpdateQuietly()
                val version = update?.let { "${it.javaClass.simpleName} ${it.versionName}" }
                model.journal.add("Daily update check: ${version ?: "nothing new"}")
                if (update != null && version != model.preferences.notifiedVersion) {
                    notify(Language.wrap(this@UpdateJob, model.preferences), update)
                    model.preferences.notifiedVersion = version
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // Tomorrow is another day.
                Log.i("Veylcord", "Couldn't look for updates", e)
            }
            jobFinished(parameters, false)
        }
        return true
    }

    override fun onStopJob(parameters: JobParameters): Boolean {
        scope.cancel()
        return true
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun notify(context: Context, update: Update) {
        val notifications = getSystemService(NotificationManager::class.java)
        val title = when (update) {
            is Update.Parts -> context.getString(R.string.notification_veylcord, update.versionName)
            is Update.Launcher -> context.getString(R.string.notification_launcher, update.versionName)
        }
        val updates = Intent(this, UpdatesActivity::class.java).putExtra(UpdatesActivity.EXTRA_CHECK, true)
        val screens = arrayOf(Intent(this, MainActivity::class.java), updates)
        screens.first().addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        notifications.createNotificationChannel(
            NotificationChannel(
                CHANNEL,
                context.getString(R.string.notification_channel),
                NotificationManager.IMPORTANCE_DEFAULT,
            ),
        )
        notifications.notify(
            JOB,
            Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_mark)
                .setColor(getColor(R.color.lavender))
                .setContentTitle(title)
                .setContentText(context.getString(R.string.notification_body))
                .setContentIntent(PendingIntent.getActivities(this, 0, screens, PendingIntent.FLAG_IMMUTABLE))
                .setAutoCancel(true)
                .build(),
        )
    }

    companion object {
        private const val JOB = 1
        private const val CHANNEL = "updates"

        /** Turns the daily check on or off, as the user wants it. Doesn't disturb one that is planned already. */
        internal fun schedule(context: Context, model: LauncherModel) {
            val isWanted = model.canUpdate && model.preferences.notify && mayNotify(context)
            val jobs = context.getSystemService(JobScheduler::class.java)
            if (!isWanted) return jobs.cancel(JOB)
            if (jobs.getPendingJob(JOB) != null) return
            jobs.schedule(
                JobInfo.Builder(JOB, ComponentName(context, UpdateJob::class.java))
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPeriodic(TimeUnit.DAYS.toMillis(1))
                    .setPersisted(true)
                    .build(),
            )
        }

        /** Whether Android lets the launcher show notifications. */
        fun mayNotify(context: Context): Boolean {
            val isGranted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            return isGranted && context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()
        }
    }
}
