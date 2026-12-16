#!/usr/bin/env bash
# Builds ../resources/discord.apk, a small app in place of Discord with what our patches look for.
# Run it when the patches move to another Discord version. Needs ANDROID_HOME and JAVA_HOME.
set -euo pipefail
cd "$(dirname "$0")"

# The same version as the patches, from a line like: "com.discord"("352.6 - Alpha", 352206)
patches=../../../../android/patches/apps/discord/patch/src/main/kotlin/app/veylcord/patches/discord/Discord.kt
version=$(sed -n -E 's/.*"com\.discord"\("([^"]+)", ([0-9]+)\).*/\2 \1/p' "$patches")
code=${version%% *}
name=${version#* }

newest() { printf '%s\n' "$@" | sort -V | tail -n 1; }
tools=$(newest "$ANDROID_HOME"/build-tools/*)
android=$(newest "$ANDROID_HOME"/platforms/android-*)/android.jar

out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
"$JAVA_HOME/bin/javac" --release 17 -cp "$android" -d "$out" src/com/discord/main/MainActivity.java
"$JAVA_HOME/bin/java" -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 28 --lib "$android" \
    --output "$out" "$out/com/discord/main/MainActivity.class"
"$tools/aapt2" compile --dir res -o "$out/res.zip"
"$tools/aapt2" link -I "$android" --manifest AndroidManifest.xml --version-code "$code" --version-name "$name" \
    -o "$out/discord.apk" "$out/res.zip"
"$JAVA_HOME/bin/jar" --update --file "$out/discord.apk" --no-manifest -C "$out" classes.dex
mkdir -p ../resources
cp "$out/discord.apk" ../resources/discord.apk
echo "Built for Discord $name ($code)"
