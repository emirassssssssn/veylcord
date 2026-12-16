import javax.inject.Inject

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.serialization)
}

kotlin {
    jvmToolchain(libs.versions.javaVersion.get().toInt())
}

android {
    namespace = "app.veylcord.launcher"
    compileSdk = libs.versions.compileSdk.get().toInt()

    defaultConfig {
        applicationId = "app.veylcord.launcher"
        // The oldest version that LSPatch supports.
        minSdk = 28
        targetSdk = libs.versions.targetSdk.get().toInt()
        versionCode = 10400
        versionName = "1.4.0"

        // The GitHub repository with the releases, as "owner/name". Without it, the launcher doesn't look for updates.
        val repository = providers.gradleProperty("veylcord.repository").getOrElse("")
        require(repository.isEmpty() || repository.matches(Regex("[\\w.-]+/[\\w.-]+"))) { "$repository isn't owner/name" }
        buildConfigField("String", "REPOSITORY", "\"$repository\"")

        // What Discord itself runs on, without 32-bit x86, which no phone has.
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a", "x86_64") }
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
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }

        release {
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

    packaging {
        // Compresses the patch engine, which makes the download half as large.
        jniLibs.useLegacyPackaging = true
    }
}

dependencies {
    implementation(libs.android.apksig)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.reseam.sdk)

    testImplementation(libs.kotlin.test)
    testImplementation(libs.reseam.sdk.jvm)
}

// The tests run on a computer, which needs the engine's other native library.
configurations.matching { it.name.endsWith("UnitTestRuntimeClasspath") }.configureEach {
    exclude(group = "app.reseam", module = "reseam-sdk-android")
}

/** The Veylcord APK from `:android`, per build type. */
val modules = listOf("debug", "release").associateWith { buildType ->
    val scope = configurations.dependencyScope("${buildType}Module")
    dependencies.add(scope.name, dependencies.project(":android", "${buildType}Module"))
    configurations.resolvable("${buildType}ModuleFiles") { extendsFrom(scope.get()) }
}

/** The patches from `android/patches`, which put the APK into Discord. */
val patchBundle: FileCollection = gradle.includedBuild("android-patches").let { build ->
    files(build.projectDir.resolve("build/reseam/veylcord.reseam")).builtBy(build.task(":bundle"))
}

/** Copies the Veylcord APK and the patches into the launcher's assets. */
abstract class PartsAssets @Inject constructor(private val fs: FileSystemOperations) : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val module: ConfigurableFileCollection

    @get:InputFiles
    @get:PathSensitive(PathSensitivity.NAME_ONLY)
    abstract val patches: ConfigurableFileCollection

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun copy() {
        fs.sync {
            from(module) {
                include("*.apk")
                rename { "veylcord.apk" }
            }
            from(patches)
            into(outputDir)
        }
    }
}

androidComponents {
    onVariants { variant ->
        val assets = tasks.register<PartsAssets>("${variant.name}PartsAssets") {
            module.from(modules.getValue(variant.buildType!!))
            patches.from(patchBundle)
        }
        variant.sources.assets?.addGeneratedSourceDirectory(assets, PartsAssets::outputDir)
    }
}

// The tests patch with the real APK and the real patches, as there is nothing else to try the engine on.
tasks.withType<Test>().configureEach {
    val module = modules.getValue("debug")
    inputs.files(module).withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.files(patchBundle).withPathSensitivity(PathSensitivity.NAME_ONLY)
    val directory = module.map { it.singleFile.path }
    val bundle = patchBundle.singleFile.path
    doFirst {
        systemProperty("veylcord.module", directory.get())
        systemProperty("veylcord.patches", bundle)
    }

    // A folder to download the real Discord to, which is about 200 MB. Without it, the test that does so is skipped.
    System.getenv("VEYLCORD_TEST_DOWNLOADS")?.let { systemProperty("veylcord.downloads", it) }
}
