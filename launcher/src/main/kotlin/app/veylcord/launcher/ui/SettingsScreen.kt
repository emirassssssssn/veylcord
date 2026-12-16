package app.veylcord.launcher.ui

import android.content.Context
import android.view.View
import android.widget.TextView
import app.veylcord.launcher.BuildConfig
import app.veylcord.launcher.Preferences
import app.veylcord.launcher.R
import app.veylcord.launcher.State
import app.veylcord.launcher.Task
import java.util.Locale

/** What the user can change. Every switch here does something. */
internal class SettingsScreen(
    private val root: View,
    private val actions: Actions,
    private val preferences: Preferences,
    canUpdate: Boolean,
) {
    interface Actions {
        fun leave()
        fun chooseLanguage()
        fun useBlack(isOn: Boolean)
        fun notify(isOn: Boolean)
        fun openUpdates()
        fun chooseTries()
        fun clearDownloads()
        fun chooseFiles()
        fun openDiagnostics()
        fun openSupport()
        fun openSource()
        fun openLicenses()
    }

    private val context = root.context
    private val language = row(R.id.language)
    private val notify = row(R.id.notify)
    private val updates = row(R.id.updates)
    private val tries = row(R.id.tries)
    private val clear = row(R.id.clear)
    private val files = row(R.id.files)

    init {
        TopBar(root, actions::leave)
        language.setOnClickListener { actions.chooseLanguage() }
        toggle(R.id.black, preferences.blackBackground, actions::useBlack)
        toggle(R.id.confirm_reinstall, preferences.confirmReinstall) { preferences.confirmReinstall = it }
        toggle(R.id.check_on_open, preferences.checkOnOpen) { preferences.checkOnOpen = it }
        notify.setOnClickListener { actions.notify(!notify.isOn) }
        updates.setOnClickListener { actions.openUpdates() }
        toggle(R.id.mobile_data, preferences.askOnMobileData) { preferences.askOnMobileData = it }
        tries.setOnClickListener { actions.chooseTries() }
        toggle(R.id.show_details, preferences.showDetails) { preferences.showDetails = it }
        clear.setOnClickListener { actions.clearDownloads() }
        files.setOnClickListener { actions.chooseFiles() }
        row(R.id.diagnostics).setOnClickListener { actions.openDiagnostics() }
        row(R.id.support).setOnClickListener { actions.openSupport() }
        row(R.id.source).setOnClickListener { actions.openSource() }
        row(R.id.source).isVisible = BuildConfig.REPOSITORY.isNotEmpty()
        row(R.id.licenses).setOnClickListener { actions.openLicenses() }
        for (id in listOf(R.id.updates_title, R.id.check_on_open, R.id.notify, R.id.updates)) {
            root.findViewById<View>(id).isVisible = canUpdate
        }
        root.findViewById<TextView>(R.id.footer).text = context.getString(R.string.footer, BuildConfig.VERSION_NAME)
    }

    private fun row(id: Int): RowView = root.findViewById(id)

    private fun toggle(id: Int, isOn: Boolean, onChange: (Boolean) -> Unit) {
        val row = row(id)
        row.isOn = isOn
        row.setOnClickListener {
            row.isOn = !row.isOn
            onChange(row.isOn)
        }
    }

    /** [languageTag] is the chosen language, or null for the one of the phone. */
    fun show(state: State, languageTag: String?, mayNotify: Boolean, canUpdate: Boolean) {
        language.show(languageName(context, languageTag))
        // Without Android's permission, nothing would come.
        notify.isOn = preferences.notify && mayNotify
        updates.show(checkText(context, state.check, canUpdate).first)
        tries.show(triesText(context, preferences.tries))

        val isIdle = !state.isBusy
        clear.isEnabled = isIdle && state.downloadedBytes > 0
        clear.show(
            when {
                state.task == Task.CLEARING -> context.getString(R.string.clearing)
                state.downloadedBytes == 0L -> context.getString(R.string.setting_clear_empty)
                else -> context.getString(R.string.setting_clear_body, context.size(state.downloadedBytes))
            },
        )
        files.isEnabled = isIdle && state.offer != null
        files.show(context.getString(R.string.setting_files_body, state.offer?.discord?.label.orEmpty()))
    }
}

internal fun languageName(context: Context, tag: String?): String = when (tag) {
    null -> context.getString(R.string.language_phone)
    else -> Locale.forLanguageTag(tag).run { getDisplayLanguage(this).replaceFirstChar { it.titlecase(this) } }
}

internal fun triesText(context: Context, tries: Int): String =
    if (tries <= 1) context.getString(R.string.tries_none)
    else context.getString(R.string.tries_some, tries - 1)
