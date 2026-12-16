"""Writes update.json, which tells the launcher what the latest release is and how to verify it.

Usage: update-metadata.py <dist> <versionName> <versionCode> <launcher versionName> <launcher versionCode>
                          <certificate SHA-256> <download URL>

See docs/launcher.md for the format.
"""

import hashlib
import json
import re
import sys
import tomllib
import zipfile
from pathlib import Path

APK = "app-release.apk"
LAUNCHER = "veylcord-launcher.apk"
PATCHES = "veylcord.reseam"
FILES = (APK, LAUNCHER, PATCHES)
ENGINE = b"Lapp/veylcord/xposed/network/engine/NetworkEngine;"
ABIS = ("arm64-v8a", "armeabi-v7a", "x86_64")


def check_module(path: Path) -> None:
    with zipfile.ZipFile(path) as apk:
        names = apk.namelist()
        if not any(name.startswith("classes") and ENGINE in apk.read(name) for name in names):
            sys.exit("The APK doesn't have the network engine")
        if "assets/veylcord.bundle" not in names:
            sys.exit("The APK doesn't have the bundle")


def check_launcher(path: Path, parts: dict[str, Path]) -> None:
    with zipfile.ZipFile(path) as apk:
        names = apk.namelist()
        for abi in ABIS:
            if f"lib/{abi}/libreseam-sdk-native.so" not in names:
                sys.exit(f"The launcher doesn't have the patch engine for {abi}")
        for name, part in parts.items():
            if f"assets/{name}" not in names or apk.read(f"assets/{name}") != part.read_bytes():
                sys.exit(f"The launcher doesn't have this release's {name}")


def target_of(patches: Path) -> dict[str, str | int]:
    """The Discord version that the patches are for. The launcher downloads exactly that one."""
    with zipfile.ZipFile(patches) as bundle:
        manifest = tomllib.loads(bundle.read("manifest.toml").decode())
    targets = {
        (package["package"], *package["versions"], *package["version_codes"])
        for patch in manifest["patches"]
        for package in patch["compatibility"]["packages"]
    }
    match list(targets):
        case [("com.discord", str(name), int(code))]:
            return {"versionName": name, "versionCode": code}
    sys.exit(f"The patches have to be for one version of Discord, not for {targets}")


def main(
    dist: Path,
    version_name: str,
    version_code: str,
    launcher_version_name: str,
    launcher_version_code: str,
    certificate: str,
    url: str,
) -> None:
    certificate = certificate.replace(":", "").lower()
    if not re.fullmatch(r"[0-9a-f]{64}", certificate):
        sys.exit("The certificate digest isn't a SHA-256 digest. Is the APK signed?")

    check_module(dist / APK)
    check_launcher(dist / LAUNCHER, {"veylcord.apk": dist / APK, PATCHES: dist / PATCHES})

    files = {}
    for name in FILES:
        data = (dist / name).read_bytes()
        files[name] = {
            "url": f"{url}/{name}",
            "size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        }

    metadata = {
        "format": 1,
        "package": "app.veylcord.xposed",
        "versionName": version_name,
        "versionCode": int(version_code),
        "certificateSha256": certificate,
        "discord": target_of(dist / PATCHES),
        "launcher": {
            "versionName": launcher_version_name,
            "versionCode": int(launcher_version_code),
        },
        "files": files,
    }
    (dist / "update.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 8:
        sys.exit(__doc__)
    main(Path(sys.argv[1]), *sys.argv[2:])
