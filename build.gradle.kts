import java.util.Properties

// Top-level build file where you can add configuration options common to all sub-projects/modules.
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.android.kmp.library) apply false
    alias(libs.plugins.kotlin.multiplatform) apply false
    alias(libs.plugins.kotlin.serialization) apply false
}

/**
 * The release key, for every app. CI gives it through the environment, a local build through
 * `signing.properties`, which has the same names. Without it, release builds are unsigned.
 */
val localSigning = Properties().apply {
    file("signing.properties").takeIf { it.isFile }?.reader()?.use { load(it) }
}
val releaseSigning = listOf("KEYSTORE_FILE", "KEYSTORE_PASSWORD", "KEY_ALIAS", "KEY_PASSWORD").associateWith { name ->
    System.getenv(name)?.takeIf { it.isNotBlank() } ?: localSigning.getProperty(name)
}
extra["releaseSigning"] = releaseSigning.takeIf { it["KEYSTORE_FILE"] != null }

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}
