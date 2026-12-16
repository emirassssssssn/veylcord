import com.android.build.api.artifact.SingleArtifact
import javax.inject.Inject

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.serialization)
}

kotlin {
    jvmToolchain(libs.versions.javaVersion.get().toInt())
}

android {
    namespace = "app.veylcord.xposed"
    compileSdk = libs.versions.compileSdk.get().toInt()

    defaultConfig {
        applicationId = "app.veylcord.xposed"
        minSdk = libs.versions.minSdk.get().toInt()
        targetSdk = libs.versions.targetSdk.get().toInt()
        versionCode = 10700
        versionName = "1.7.0"
    }

    sourceSets {
        named("main") {
            kotlin.directories += "src/main/kotlin"
        }
    }

    @Suppress("UNCHECKED_CAST")
    val signing = rootProject.extra["releaseSigning"] as Map<String, String>?
    if (signing != null) {
        signingConfigs {
            create("release") {
                storeFile = rootProject.file(signing.getValue("KEYSTORE_FILE"))
                storePassword = signing.getValue("KEYSTORE_PASSWORD")
                keyAlias = signing.getValue("KEY_ALIAS")
                keyPassword = signing.getValue("KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        debug {
            isDebuggable = true
            isMinifyEnabled = false
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }

        release {
            isDebuggable = false
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.toVersion(libs.versions.javaVersion.get())
        targetCompatibility = JavaVersion.toVersion(libs.versions.javaVersion.get())
    }

    buildFeatures {
        buildConfig = true
    }

    testOptions {
        // Logger wraps android.util.Log; return default values so unit tests can run.
        unitTests.isReturnDefaultValues = true
    }
}

dependencies {
    compileOnly(libs.xposed.api)

    implementation(project(":android:api"))

    implementation(libs.androidx.core.ktx)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.ktor.client.core)
    implementation(libs.ktor.client.cio)

    testImplementation(libs.kotlin.test)
}

/** The JS bundle and its manifest from `:bundle`, per build type. Debug builds ship the development bundle. */
val bundles = listOf("debug", "release").associateWith { buildType ->
    val scope = configurations.dependencyScope("${buildType}Bundle")
    dependencies.add(scope.name, dependencies.project(":bundle", "${buildType}Bundle"))
    configurations.resolvable("${buildType}BundleFiles") { extendsFrom(scope.get()) }
}

/** The external plugins from `:bundle`, which the tests install. */
val externalPlugins = configurations.dependencyScope("externalPlugins")
dependencies.add(externalPlugins.name, dependencies.project(":bundle", "plugins"))
val externalPluginFiles = configurations.resolvable("externalPluginFiles") { extendsFrom(externalPlugins.get()) }

tasks.withType<Test>().configureEach {
    val plugins = objects.fileCollection().from(externalPluginFiles)
    inputs.files(plugins).withPathSensitivity(PathSensitivity.RELATIVE)
    jvmArgumentProviders.add { listOf("-Dveylcord.plugins=${plugins.singleFile}") }
}

/** Copies the bundle and its manifest into the APK's assets. */
abstract class BundleAssets @Inject constructor(private val fs: FileSystemOperations) : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.NAME_ONLY)
    abstract val bundle: ConfigurableFileCollection

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun copy() {
        fs.sync {
            from(bundle) { include("veylcord.bundle", "manifest.json") }
            into(outputDir)
        }
    }
}

// The APK of each build type, which :launcher ships.
configurations.consumable("debugModule")
configurations.consumable("releaseModule")

androidComponents {
    onVariants { variant ->
        artifacts.add("${variant.name}Module", variant.artifacts.get(SingleArtifact.APK))

        val assets = tasks.register<BundleAssets>("${variant.name}BundleAssets") {
            bundle.from(bundles.getValue(variant.buildType!!))
        }
        variant.sources.assets?.addGeneratedSourceDirectory(assets, BundleAssets::outputDir)
    }
}
