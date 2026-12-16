package app.veylcord.launcher

import android.content.Intent
import android.os.Bundle
import android.view.WindowManager
import app.veylcord.launcher.ui.AppActivity
import app.veylcord.launcher.ui.DetailsActivity
import app.veylcord.launcher.ui.HomeScreen
import app.veylcord.launcher.ui.InstallActivity
import app.veylcord.launcher.ui.SettingsActivity
import app.veylcord.launcher.ui.UpdatesActivity
import kotlinx.coroutines.launch

internal class MainActivity : AppActivity(), HomeScreen.Actions {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Some home screens start the app anew instead of going back to it.
        if (!isTaskRoot && intent.hasCategory(Intent.CATEGORY_LAUNCHER) && intent.action == Intent.ACTION_MAIN) {
            return finish()
        }
        setContentView(R.layout.screen_home)
        val screen = HomeScreen(findViewById(R.id.root), this, readDiagnostics(this).hasUsualPageSize)
        scope.launch {
            model.state.collect {
                screen.show(it, model.canUpdate)
                // Work takes a while, and a phone that sleeps could stop it.
                if (it.isBusy) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
    }

    override fun openRun() = open(InstallActivity::class.java)

    override fun openUpdates() = open(UpdatesActivity::class.java)

    override fun openDetails() = open(DetailsActivity::class.java)

    override fun openSettings() = open(SettingsActivity::class.java)

    override fun showQuestion() = model.showQuestion()

    override fun cancel() = model.cancel()

    override fun closeNotice() {
        model.dismissFailure()
        model.leaveRun()
    }
}
