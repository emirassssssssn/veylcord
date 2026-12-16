package app.veylcord.launcher

import android.app.Application

class LauncherApp : Application() {
    internal val model by lazy { LauncherModel(this) }

    override fun onCreate() {
        super.onCreate()
        Language.handOver(this, model.preferences)
        UpdateJob.schedule(this, model)
    }
}
