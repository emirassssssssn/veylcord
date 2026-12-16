// SPDX-FileCopyrightText: 2026 Cossale <hello@auna.li>
// SPDX-License-Identifier: AGPL-3.0-or-later

package app.veylcord.patches.discord

import app.reseam.patch.patch

/** Discord's launcher icons, both adaptive icons over a channel colour. */
private val LAUNCHER_ICONS = listOf(
    "ic_logo_square", "ic_logo_round",
    "ic_logo_square_beta", "ic_logo_round_beta",
    "ic_logo_square_canary", "ic_logo_round_canary"
)

private const val BACKGROUND = "veylcord_icon_background"
private const val FOREGROUND = "veylcord_icon_foreground"

val veylcordIcon = patch(PatchStrings.icon) {
    description(PatchStrings.iconDescription)
    compatibleWith(DISCORD)

    execute {
        resources.addColor(BACKGROUND, "#FF0B1F24")
        // The same image as the icon of the launcher app.
        resources.addFile(
            "drawable",
            FOREGROUND,
            "res/drawable-nodpi/$FOREGROUND.webp",
            resource("/icon/foreground.webp").readBytes(),
            "nodpi",
        )
        for (icon in LAUNCHER_ICONS) {
            // Some icons may not exist due to resource shrinking
            if (!resources.exists("mipmap", icon)) continue

            // The adaptive icon is the anydpi-v26 configuration; the density ones are plain PNGs.
            val adaptive = resources.paths("mipmap", icon).filter { it.endsWith(".xml") }
            check(adaptive.isNotEmpty()) { "mipmap/$icon has no adaptive icon" }
            adaptive.forEach { path ->
                files.editXml(path) {
                    val background = findByTag("background").singleOrNull() ?: error("$path has no background layer")
                    background["android:drawable"] = "@color/$BACKGROUND"
                    val foreground = findByTag("foreground").singleOrNull() ?: error("$path has no foreground layer")
                    foreground["android:drawable"] = "@drawable/$FOREGROUND"
                }
            }
        }
    }
}
