package app.veylcord.launcher.ui

import android.graphics.drawable.Drawable
import android.view.View
import android.widget.ImageView
import android.widget.TextView
import app.veylcord.launcher.BuildConfig
import app.veylcord.launcher.R
import app.veylcord.launcher.State

/** Everything that Android and the launcher know about the installed Veylcord. */
internal class DetailsScreen(private val root: View, actions: Actions) {
    interface Actions {
        fun leave()
        fun openApp()
        fun openAppSettings()
        fun copyAll()
        fun remove()
    }

    private val context = root.context
    private val identity: View = root.findViewById(R.id.identity)
    private val icon: ImageView = root.findViewById(R.id.icon)
    private val name: TextView = root.findViewById(R.id.name)
    private val status: StatusView = root.findViewById(R.id.status)
    private val empty: View = root.findViewById(R.id.empty)
    private val hint: View = root.findViewById(R.id.hint)
    private val facts: View = root.findViewById(R.id.facts)
    private val openApp: RowView = root.findViewById(R.id.open_app)
    private val appSettings: RowView = root.findViewById(R.id.app_settings)
    private val remove: RowView = root.findViewById(R.id.remove)

    init {
        TopBar(root, actions::leave)
        openApp.setOnClickListener { actions.openApp() }
        appSettings.setOnClickListener { actions.openAppSettings() }
        root.findViewById<View>(R.id.copy).setOnClickListener { actions.copyAll() }
        remove.setOnClickListener { actions.remove() }
        remove.paint(R.color.bad)
        fact(R.id.launcher_version).show(versionOf(BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE.toLong()))
        fact(R.id.launcher_package).show(context.packageName)
        fact(R.id.repository).show(BuildConfig.REPOSITORY)
    }

    private fun fact(id: Int): FactView = root.findViewById(id)

    private fun versionOf(name: String?, code: Long) = context.getString(R.string.version_with_code, name ?: "?", code)

    /** [appIcon] is what the installed app has on the home screen. */
    fun show(state: State, appIcon: Drawable?) {
        val installed = state.installed
        val app = installed?.app
        for (view in listOf(identity, hint, facts, openApp, appSettings, remove)) view.isVisible = installed != null
        empty.isVisible = installed == null
        remove.isEnabled = !state.isBusy
        if (installed == null || app == null) return

        icon.setImageDrawable(appIcon)
        name.show(app.name)
        if (hasUpdate(state)) status.show(context.getString(R.string.home_outdated), Tone.ACCENT)
        else status.show(context.getString(R.string.status_installed), Tone.GOOD)

        fact(R.id.veylcord_version).show(
            installed.module?.run { versionOf(versionName, versionCode) } ?: context.getString(R.string.version_unknown),
        )
        fact(R.id.discord_version).show(installed.discord.run { versionOf(label, code) })
        fact(R.id.package_name).show(app.packageName)
        fact(R.id.installed_at).show(context.dateTime(app.installedAt))
        fact(R.id.updated).show(context.dateTime(app.updatedAt))
        fact(R.id.size).show(context.size(app.bytes))
        fact(R.id.channel).show(context.getString(R.string.channel_stable).takeIf { BuildConfig.REPOSITORY.isNotEmpty() })
        fact(R.id.sdk).show(context.getString(R.string.sdk_range, app.minSdk, app.targetSdk))
        fact(R.id.apks).show(app.apks.size.toString())
        fact(R.id.signed_by).show(
            context.getString(if (installed.ours) R.string.signed_by_launcher else R.string.signed_by_other),
        )
        // The whole digest is for copying. People compare the beginning.
        fact(R.id.certificate).show(app.certificate?.take(SHOWN_DIGITS)?.chunked(4)?.joinToString(" "), app.certificate)
    }

    private companion object {
        const val SHOWN_DIGITS = 16
    }
}
