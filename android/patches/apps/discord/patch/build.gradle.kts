import org.jetbrains.kotlin.gradle.dsl.JvmTarget

val lspatch =
    tasks.register<VerifiedDownload>("downloadLspatch") {
        url = "https://github.com/JingMatrix/LSPatch/releases/download/v1.2/lspatch-v1.2-487-release.jar"
        sha256 = "d238fdc414d121b7fa454d8b4ccf420df3a8c97d563761861ff92bd9c5da2165"
        output = layout.buildDirectory.file("lspatch/lspatch.jar")
    }

dependencies { implementation(files(lspatch)) }

// The engine's plugin asks for a JDK 17. The JDK that runs Gradle makes the same Java 17 classes.
kotlin {
    jvmToolchain(JavaVersion.current().majorVersion.toInt())
    compilerOptions { jvmTarget = JvmTarget.JVM_17 }
}

java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

// The launcher app and the modded Discord share one icon.
tasks.processResources {
    from(rootDir.resolve("../../launcher/src/main/res/drawable-nodpi/ic_launcher_foreground.webp")) {
        into("icon")
        rename { "foreground.webp" }
    }
}

reseamStrings { objectName = "app.veylcord.patches.discord.PatchStrings" }
