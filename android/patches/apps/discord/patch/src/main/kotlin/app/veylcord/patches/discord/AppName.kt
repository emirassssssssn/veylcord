// SPDX-FileCopyrightText: 2026 Cossale <hello@auna.li>
// SPDX-License-Identifier: AGPL-3.0-or-later

package app.veylcord.patches.discord

import app.reseam.patch.patch

val changeAppName = patch(PatchStrings.appName) {
    description(PatchStrings.appNameDescription)
    compatibleWith(DISCORD)

    val appNameOption = stringOption(
        "appName",
        title = PatchStrings.appNameOption,
        description = PatchStrings.appNameOptionDescription,
        default = "Veylcord",
    )

    execute {
        val name = options[appNameOption]
        manifest.edit {
            findByTag("application").single()["android:label"] = name
            // An activity's own label wins over the app's, and Discord's launcher activity has one.
            findByTag("activity").filter { it["android:label"] != null }.forEach { it["android:label"] = name }
        }
    }
}
