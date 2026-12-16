package app.veylcord.launcher

import android.app.LocaleManager
import android.content.Context
import android.content.res.Configuration
import android.content.res.Resources
import android.os.Build
import android.os.LocaleList
import java.util.Locale

/** The launcher's own language, next to the one of the phone. */
internal object Language {
    /** The languages that the launcher has texts in, as in res/xml/locales.xml. */
    val TAGS = listOf("en", "tr")

    /** The chosen language's tag, or null for the phone's language. */
    fun get(context: Context, preferences: Preferences): String? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            // The user can also choose it in Android's settings.
            val locales = context.getSystemService(LocaleManager::class.java).applicationLocales
            if (locales.isEmpty) null else TAGS.firstOrNull { it == locales[0].language }
        } else {
            preferences.language
        }

    /** Android 13 and above show the open screens again on their own. */
    fun set(context: Context, preferences: Preferences, tag: String?) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.getSystemService(LocaleManager::class.java).applicationLocales =
                if (tag == null) LocaleList.getEmptyLocaleList() else LocaleList.forLanguageTags(tag)
        } else {
            preferences.language = tag
        }
    }

    /** Gives Android the choice from before the phone had Android 13. From then on, only Android knows it. */
    fun handOver(context: Context, preferences: Preferences) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val tag = preferences.language ?: return
        if (get(context, preferences) == null) set(context, preferences, tag)
        preferences.language = null
    }

    /** Puts the chosen language into [base], where Android doesn't do that. */
    fun wrap(base: Context, preferences: Preferences): Context {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return base
        val locale = preferences.language?.let(Locale::forLanguageTag)
            ?: Resources.getSystem().configuration.locales[0]
        // Dates and numbers go by this one.
        Locale.setDefault(locale)
        if (preferences.language == null) return base
        return base.createConfigurationContext(Configuration(base.resources.configuration).apply { setLocale(locale) })
    }
}
