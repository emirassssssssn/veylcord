package app.veylcord.launcher.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.WindowManager
import app.veylcord.launcher.BuildConfig
import app.veylcord.launcher.Diagnostics
import app.veylcord.launcher.Language
import app.veylcord.launcher.R
import app.veylcord.launcher.Run
import app.veylcord.launcher.ServerCheck
import app.veylcord.launcher.UpdateJob
import app.veylcord.launcher.VEYLCORD_PACKAGE
import app.veylcord.launcher.checkServer
import app.veylcord.launcher.https
import app.veylcord.launcher.readDiagnostics
import app.veylcord.launcher.reportOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

// Connects the screens with Android and with the launcher's work. How they look is in the classes next to this file.

private const val SUPPORT_SERVER = "https://discord.gg/D6HCcNKWEB"

internal class InstallActivity : AppActivity(), InstallScreen.Actions {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.screen_install)
        val screen = InstallScreen(findViewById(R.id.root), this, model.preferences.showDetails)
        scope.launch {
            model.state.collect { state ->
                // There is nothing to show if Android has ended the launcher in the meantime.
                val run = state.run ?: return@collect finish()
                screen.show(run, state, model.downloadDirectory)
                // This takes a while, and a phone that sleeps could stop it.
                if (run.isRunning) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
    }

    /** The work goes on, and the first screen shows it too. */
    override fun leave() = finish()

    override fun onPause() {
        super.onPause()
        // A problem stays in sight on the first screen. Everything else has been seen.
        if (isFinishing && model.state.value.run?.status != Run.Status.FAILED) model.leaveRun()
    }

    override fun cancel() = model.cancel()

    override fun retry() = model.retry()

    override fun removeAndInstall() = model.installReady()

    override fun showQuestion() = model.showQuestion()

    override fun rememberDetails(isOpen: Boolean) {
        model.preferences.showDetails = isOpen
    }
}

internal class UpdatesActivity : AppActivity(), UpdatesScreen.Actions {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.screen_updates)
        val screen = UpdatesScreen(findViewById(R.id.root), this, model.canUpdate)
        scope.launch { model.state.collect(screen::show) }
        if (savedInstanceState == null) checkIfAsked(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        checkIfAsked(intent)
    }

    /** What a notification is about was found in the background, and the launcher may have been closed since then. */
    private fun checkIfAsked(intent: Intent) {
        if (intent.getBooleanExtra(EXTRA_CHECK, false)) model.checkForUpdates()
    }

    override fun leave() = finish()

    override fun check() = model.checkForUpdates()

    override fun openRun() = open(InstallActivity::class.java)

    override fun openChange(url: String) = open(url)

    companion object {
        const val EXTRA_CHECK = "app.veylcord.launcher.CHECK"
    }
}

internal class DetailsActivity : AppActivity(), DetailsScreen.Actions {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.screen_details)
        val screen = DetailsScreen(findViewById(R.id.root), this)
        scope.launch { model.state.collect { screen.show(it, appIcon()) } }
    }

    private fun appIcon(): Drawable? = try {
        packageManager.getApplicationIcon(VEYLCORD_PACKAGE)
    } catch (_: PackageManager.NameNotFoundException) {
        null
    }

    override fun leave() = finish()

    override fun openAppSettings() =
        open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$VEYLCORD_PACKAGE")), "")

    override fun copyAll() =
        copy(getString(R.string.details), reportOf(readDiagnostics(this), model.state.value, emptyList(), log = ""))
}

internal class SettingsActivity : AppActivity(), SettingsScreen.Actions {
    private lateinit var screen: SettingsScreen

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.screen_settings)
        screen = SettingsScreen(findViewById(R.id.root), this, model.preferences, model.canUpdate)
        scope.launch { model.state.collect { show() } }
    }

    override fun onResume() {
        super.onResume()
        // The user may come back from Android's settings, where they can allow notifications.
        UpdateJob.schedule(this, model)
        show()
    }

    private fun show() = screen.show(
        model.state.value,
        Language.get(this, model.preferences),
        UpdateJob.mayNotify(this),
        model.canUpdate,
    )

    override fun leave() = finish()

    override fun chooseLanguage() {
        val current = Language.get(this, model.preferences)
        val sheet = Sheet(this, R.string.language)
        for (tag in listOf(null) + Language.TAGS) {
            sheet.choice(languageName(this, tag), tag == current) {
                Language.set(this, model.preferences, tag)
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) recreate()
            }
        }
        show(sheet)
    }

    override fun useBlack(isOn: Boolean) {
        model.preferences.blackBackground = isOn
        recreate()
    }

    override fun notify(isOn: Boolean) {
        if (isOn && !UpdateJob.mayNotify(this)) return askForNotifications()
        model.preferences.notify = isOn
        UpdateJob.schedule(this, model)
        show()
    }

    private fun askForNotifications() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_NOTIFICATIONS)
        } else {
            explainNotifications()
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, results: IntArray) {
        if (requestCode != REQUEST_NOTIFICATIONS || results.isEmpty()) return
        if (results.first() == PackageManager.PERMISSION_GRANTED) notify(true) else explainNotifications()
    }

    /** Android doesn't ask again after a second no, so only its settings help. */
    private fun explainNotifications() = show(
        Sheet(this, R.string.notifications_title, getString(R.string.notifications_body))
            .action(R.string.action_open_settings, Sheet.Style.PRIMARY) {
                val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                open(intent.putExtra(Settings.EXTRA_APP_PACKAGE, packageName), "")
            }
            .action(R.string.action_cancel),
    )

    override fun openUpdates() = open(UpdatesActivity::class.java)

    override fun chooseTries() {
        val sheet = Sheet(this, R.string.setting_tries, getString(R.string.setting_tries_body))
        for (tries in TRIES) {
            sheet.choice(triesText(this, tries), tries == model.preferences.tries) {
                model.preferences.tries = tries
                show()
            }
        }
        show(sheet)
    }

    override fun clearDownloads() = show(
        Sheet(this, R.string.clear_title, getString(R.string.clear_body))
            .action(R.string.action_clear, Sheet.Style.DANGER, model::clearDownloads)
            .action(R.string.action_cancel),
    )

    override fun chooseFiles() {
        // Archives of APKs have no type that all file managers agree on.
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        @Suppress("DEPRECATION")
        startActivityForResult(intent, REQUEST_FILES)
    }

    @Deprecated("The replacement needs a library")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != REQUEST_FILES || resultCode != RESULT_OK || data == null) return
        val clip = data.clipData
        val uris = if (clip != null) List(clip.itemCount) { clip.getItemAt(it).uri } else listOfNotNull(data.data)
        if (uris.isNotEmpty()) start { model.installFiles(uris) }
    }

    override fun openDiagnostics() = open(DiagnosticsActivity::class.java)

    override fun openSupport() = open(SUPPORT_SERVER)

    override fun openSource() = open("https://github.com/${BuildConfig.REPOSITORY}")

    override fun openLicenses() {
        val font = resources.openRawResource(R.raw.montserrat_license).bufferedReader().use { it.readText() }
        show(Sheet(this, R.string.licenses, getString(R.string.licenses_text, font)))
    }

    private companion object {
        const val REQUEST_FILES = 1
        const val REQUEST_NOTIFICATIONS = 2

        /** With the first one. */
        val TRIES = listOf(1, 4, 11)
    }
}

internal class DiagnosticsActivity : ScreenActivity(), DiagnosticsScreen.Actions {
    private lateinit var screen: DiagnosticsScreen
    private lateinit var diagnostics: Diagnostics
    private var servers = ServerCheck.HOSTS.map { ServerCheck(it) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.screen_diagnostics)
        diagnostics = readDiagnostics(this)
        screen = DiagnosticsScreen(findViewById(R.id.root), this)
        screen.show(diagnostics)
        screen.show(servers, isRunning = false)
        showLog()
    }

    private fun showLog() {
        scope.launch { screen.show(withContext(Dispatchers.IO) { model.journal.read() }) }
    }

    override fun leave() = finish()

    override fun checkServers() {
        servers = servers.map { it.copy(result = null) }
        screen.show(servers, isRunning = true)
        scope.launch {
            for (check in servers.map { async(Dispatchers.IO) { https.checkServer(it.host) } }) {
                val result = check.await()
                servers = servers.map { if (it.host == result.host) result else it }
                screen.show(servers, isRunning = servers.any { it.result == null })
            }
        }
    }

    override fun copyReport() =
        copy(getString(R.string.diagnostics), reportOf(diagnostics, model.state.value, servers, model.journal.read()))

    override fun clearLog() {
        model.journal.clear()
        screen.show(log = "")
    }
}
