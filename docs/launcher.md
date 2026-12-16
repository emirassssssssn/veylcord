# Launcher

The launcher is an Android app that installs a Discord with Veylcord on the user's phone, and keeps it up to date. This document is for people who maintain, build, or release it.

The network engine is part of Veylcord, so it comes with the launcher too. Users never need a separate APK for it, or root.

## How it works

The user presses one button. The launcher then does this:

1. **Download Discord.** It gets Discord's original APKs, about 200 MB, in exactly the version that the patches are for. It first asks for a single byte of each file, as the answer says how large the file is. That way, the progress is that of the whole download from the start. If the connection breaks, it goes on where it stopped.
2. **Check them.** Every APK has to be `com.discord`, in the right version, with a valid signature by one of Discord's own certificates. Discord publishes those in [assetlinks.json](https://discord.com/.well-known/assetlinks.json), and `Discord.kt` has a copy.
3. **Mod them.** The [Reseam](https://reseam.app) engine runs our patches from [android/patches](../android/patches) on the phone. They put Veylcord in with [LSPatch](https://github.com/JingMatrix/LSPatch) 1.2, and change the name, the icon, and the package name to `app.veylcord`.
4. **Sign them** with a key that the phone made for itself.
5. **Install them** with `PackageInstaller`. Android asks the user each time.

Because of its own package name, the result is a second app. The original Discord stays as it is, and the user doesn't have to remove it.

The finished files stay on disk until they are installed. If the user cancels, or the launcher gets closed, it offers them again. If Android finished the installation in the meantime, the launcher notices that and deletes them.

### Screens

| Screen | What it's for |
| --- | --- |
| Home (`HomeScreen.kt`) | What is installed, what is the newest, and one button for what to do about it: install, continue, update, or reinstall |
| Installation (`InstallScreen.kt`) | The seven stages of an installation, with the amount, the speed, the time that is left, and the technical details |
| Updates (`UpdatesScreen.kt`) | Versions, size and date of the update, the notes of the release, and the latest commits |
| App details (`DetailsScreen.kt`) | What Android knows about the installed app. A touch copies a line |
| Settings (`SettingsScreen.kt`) | Language, black background, update checks, notifications, downloads, and the user's own Discord files |
| Diagnostics (`DiagnosticsScreen.kt`) | The phone, whether the servers can be reached, and a log |

The classes in `ui` only show a `State`, and tell an `Actions` interface what the user pressed. The activities connect them with `LauncherModel`, which does the work. It belongs to the process, so an installation goes on when the user leaves its screen. There is only one at a time.

Veylcord's mark shows the progress. It has four blades, for the download, the check, the modding, and Android's part. Each fills up with the real progress of its own part (`Run.kt`). Where nobody knows the progress, such as while Android asks the user, the blade pulsates, and there is no number. Nothing is shown as done before it is, and "Installed" only comes after Android's answer.

The colors are in `res/values/colors.xml`, and the texts' styles in `res/values/styles.xml`. Lavender is only for what the user can do next, and for what is new or in progress. The mark's own colors are only in the mark. Titles and numbers are in Montserrat, like the banner. The files in `res/font` only have the characters of European languages.

### What stays on the phone

The log has the steps of installations, update checks, and errors, without anything about the user. `withoutSecrets` takes addresses out of it that the servers made for this phone only. Nobody gets the log unless the user copies it.

### The user's own files

In the settings, the user can also choose Discord's original files (`.apk`, `.apks`, `.apkm`, `.xapk`), for when the download doesn't work. They go through the same checks.

### Why the phone does the work

Discord's code belongs to Discord, so nobody may publish a modded Discord APK. This way, we only publish our own code, and the phone gets Discord's part from elsewhere. **Never put modded Discord APKs into a release.**

## Where Discord comes from

`Discord.kt` has two servers, `proxy.vd.ushie.dev` and `tracker.vendetta.rocks`. Both were made for other Discord mods, and the second is for when the first doesn't work. The path is `/tracker/download/<version code>/<part>`, and the parts are `base`, `config.arm64_v8a`, `config.en`, and so on. They pass the request on to Google's servers, so the files are what Google Play has, also of older versions.

We don't control these servers. They could be slow, stop, or send something else:

- The launcher doesn't trust them. It uses a file only with Discord's own signature (step 2).
- They see the IP address of the phone, and which version it asks for. The launcher sends nothing about the user.
- If both are down, the user can still choose files in the settings. For a server of your own, change `MIRRORS`.

They only have the split for English, and for one screen density (`xxhdpi`). Android scales images for other screens. Discord's own texts are in the base APK in all languages. Only a few texts of Android's libraries, such as those for screen readers, can be in English.

## Keys

There are three, and they have nothing to do with each other:

| Key | What it signs | Where it is |
| --- | --- | --- |
| Release key | The launcher and Veylcord's APK | `KEYSTORE_FILE`, on the maintainer's computer |
| Patches key | `veylcord.reseam`, our patches | `PATCHES_KEY_FILE`, on the maintainer's computer |
| Phone key | The modded Discord | Made on each phone (`SigningKey.kt`) |

**Keep the first two, and the password, safe in more than one place.** Installed launchers only take updates that are signed with both. Without them, every user has to install a new launcher by hand.

With one phone key for everyone, it would have to be inside of the launcher, and anyone could take it and make an app that Android accepts as an update of the modded Discord. Backups leave the phone key out. If the user removes the launcher, the key is gone. The next update then needs the modded Discord to be removed, which signs the user out of it. The launcher explains that first.

## Updates

The home screen shows what is installed, and the newest version. If there is something newer, the button becomes "Update". The user stays signed in.

Builds with the Gradle property `veylcord.repository`, as `owner/name`, look for updates in that GitHub repository's latest release. They do so when the user opens the launcher, at most every 15 minutes, unless the user turned that off, or when the user asks for it. With notifications turned on in the settings, they also do so once a day while the launcher is closed, and the notification opens the updates and looks again. As long as the repository has no release, the launcher says so, and installs the Veylcord that it came with. Without the property, the launcher never looks for updates, and only connects to the servers above. The release workflow sets it.

Each release has an `update.json`, written by `.github/scripts/update-metadata.py`:

```json
{
  "format": 1,
  "package": "app.veylcord.xposed",
  "versionName": "1.4.0",
  "versionCode": 10400,
  "certificateSha256": "<64 hex digits>",
  "discord": { "versionName": "352.6 - Alpha", "versionCode": 352206 },
  "launcher": { "versionName": "1.1.0", "versionCode": 10100 },
  "files": {
    "app-release.apk": { "url": "https://...", "size": 123, "sha256": "<64 hex digits>" },
    "veylcord-launcher.apk": { "url": "https://...", "size": 123, "sha256": "<64 hex digits>" },
    "veylcord.reseam": { "url": "https://...", "size": 123, "sha256": "<64 hex digits>" }
  }
}
```

The launcher uses a download only if all of this is true:

- The address is HTTPS, and Android accepts its certificate.
- `versionCode` is higher than what the launcher has, so nobody can push an old version.
- Each file has exactly `size` bytes, and the digest `sha256`.
- The package name and the version inside of the APK are the expected ones, and the patches are for the Discord version in `discord`.
- The APK's signature is valid, and made with the key that the launcher itself is signed with.
- The patches are signed with the same key as the ones that came with the launcher.

The last two points prove who made the update. The address and the digests could come from someone who took over the download server, but the keys can't.

If only Veylcord or the patches are new, the launcher downloads those (about 19 MB), and Discord only if its version changed. A new launcher (about 37 MB) comes first, as it brings the newest Veylcord with it.

### Supporting a new Discord version

1. Change the version in `android/patches/apps/discord/patch/src/main/kotlin/app/veylcord/patches/discord/Discord.kt`.
2. Run `launcher/src/test/fixture/build.sh`, which makes the small app for the tests in the same version.
3. Run the tests with the real Discord, see below. They also show whether the servers have this version.
4. Install the result on a phone, and try it.
5. Run the release workflow with a higher version. The launchers then offer the update.

The launcher also shows the notes of the latest release and the latest commits, which it gets from GitHub's API. GitHub writes the notes from the pull requests, and sorts them by the labels in `.github/release.yml`: `feature`, `enhancement`, `bug`, and `security`. The launcher knows those groups, and shows their titles in the user's language. Other headings stay as they are. The notes themselves aren't translated.

### Upgrading the engine

The engine's version is in three places, which belong together: `android/patches/settings.gradle.kts`, `reseam` in `gradle/libs.versions.toml`, and the digests of the command line tool in `settings.gradle.kts`. Older launchers can't use patches that are packed with a newer engine, so raise the launcher's version too.

We stay on 1.1.0 for now. Since 1.2.0, the engine adds a component to every app that reports crashes to Reseam's own manager app, which we don't use.

## Build

You need the Android SDK, JDK 25, and the Deno version from `bundle/.dvmrc` on `PATH`. The patches can only be packed on Windows and Linux with a 64-bit Intel or AMD processor. On other systems, the launcher is left out of the build.

```sh
# Builds Veylcord and the patches too, and puts them into the launcher.
./gradlew :launcher:assembleRelease -Pveylcord.repository=veylcord/veylcord
./gradlew :launcher:testDebugUnitTest
```

The APK is in `launcher/build/outputs/apk/release`. The build downloads Reseam's command line tool and LSPatch once, and checks their digests.

Release builds are signed with the keys from the environment, or from `signing.properties` in the repository's root. Git ignores that file:

```properties
KEYSTORE_FILE=C:/path/to/veylcord-release.p12
KEYSTORE_PASSWORD=...
KEY_ALIAS=...
KEY_PASSWORD=...
PATCHES_KEY_FILE=C:/path/to/veylcord-patches.key
```

Without `PATCHES_KEY_FILE`, the build makes a key of its own. That's fine for trying things out, but such a launcher doesn't take the updates of real releases.

The release workflow needs the same as secrets: `KEYSTORE` and `PATCHES_SIGNING_KEY` are the two files in Base64, and `KEYSTORE_PASSWORD` and `KEY_PASSWORD` are the passwords. `KEY_ALIAS` is a variable.

For a new launcher version, raise `versionCode` and `versionName` in `launcher/build.gradle.kts` by hand. The release workflow only raises Veylcord's own.

## Tests

The unit tests run the real engine with our real patches and the real Veylcord APK, on a small app in place of Discord. With a folder in `VEYLCORD_TEST_DOWNLOADS`, they also download the real Discord to it once, and mod that:

```sh
VEYLCORD_TEST_DOWNLOADS=/path/to/a/folder ./gradlew :launcher:testDebugUnitTest
```

Tested on December 16, 2026, on a Windows computer:

| What | Result |
| --- | --- |
| Unit tests | 68 passed |
| Discord 352.6 downloaded from the real servers, checked, and modded by the launcher's own code | All four APKs signed, with the right package, versions, and Veylcord |
| Downloads that break off, continue, start over, or come from the second server | Complete and correct |
| Canceling during a download, during the checks, and with connections made to behave like Android's | It ends, and nothing that was downloaded is lost |
| Servers that don't say how large a file is | Downloaded, without a percentage |
| Files with a foreign signature, another version, or another app, and web pages in place of files | Refused |
| Updates with a wrong size, digest, version, package, or key, and changed patches | Refused |
| The files of a release, made by the same steps as in the workflow, read by the launcher's update code | Accepted |
| Memory for modding Discord | About 430 MB in total, and less than 64 MB of it for Java |
| Every class and method that the patches take from the launcher | All there |
| Every framework call in the APK, compared with the API of Android 9 | All exist, are behind a version check, or belong to parts of libraries that the launcher doesn't use |
| All screens in all of their states, drawn by the launcher's own code in Android Studio's layout engine, in Turkish and English: 320 to 1024 dp wide, upright and sideways, and with text of up to twice the size | Nothing cut off |

Not tested yet:

- **The launcher's whole way on a phone.** The modded Discord has started on a real phone, and Veylcord's settings opened in it. Updates, broken downloads, and other phones have only been tested on the computer, where the emulator does not run.
- A release on GitHub, and an update from there, as there is no release yet.

## Limits

- Android 9 or above, as LSPatch needs it. Veylcord itself runs on Android 7, but not through the launcher.
- Phones with 64-bit or 32-bit ARM processors, and 64-bit Intel or AMD ones.
- Discord needs about 200 MB for the download, and modding it about 700 MB more for a moment.
- The launcher has to stay open while it works. Android may stop it in the background. It then goes on where the download stopped.
- LSPatch aligns its native library for 4 KB memory pages. On phones with 16 KB pages, the modded Discord may not start. The launcher says so there.
- Google Play can't update the modded Discord, and some of Google's services may not work in it, as it has another package name and signature. Push notifications are the one to try first.
- Google Play Protect may warn about the modded Discord, as it doesn't know its signature.

## Licenses

LSPatch is licensed under the GPL-3.0, like this project. The patches and the Reseam engine are licensed under the AGPL-3.0-or-later, "Copyright (C) 2026 Cossale and Reseam contributors". The GPL-3.0 allows this combination in its section 13. The launcher's settings show this notice, which has to stay.

The typeface Montserrat is licensed under the SIL Open Font License 1.1. The launcher shows that license too, and has it in `res/raw/montserrat_license.txt`.
