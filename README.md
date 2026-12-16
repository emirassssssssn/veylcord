<p align="center">
    <img width="100%" src="assets/banner.webp" alt="Veylcord">
</p>
<p align="center"><strong>Supercharge your Discord experience.</strong> A client modification for Discord mobile.</p>
<p align="center">
    <a href="https://discord.gg/D6HCcNKWEB">
        <img src="https://img.shields.io/badge/Support_Server-FF5A36?style=for-the-badge&logo=discord&logoColor=F3EEE6" alt="Support Server">
    </a>
</p>

## ❓ About

Veylcord is a client modification for Discord mobile. This repository is a monorepo that builds Veylcord.

## ✨ Features

- **🔌 Plugins**: Silent Typing, No Reply Mention and Clean Links are built in, and you can [write your own](docs/plugins.md) and [share it with everyone](CONTRIBUTING.md)
- **🧪 Experiments**: Try out Discord's new features before they're rolled out
- **🛡️ No Track**: Turn off Discord and Sentry analytics
- **🌐 Network engine**: Connect on networks that block Discord, without a VPN app (Android only, [how it works](docs/network-engine.md))

## 💬 Support

Join the [support server](https://discord.gg/D6HCcNKWEB) for downloads, help and updates. Veylcord is owned and maintained by [@emirassn](https://discord.com/users/1237835085206650953).

## 👷 Codebase

Veylcord uses TypeScript and Kotlin Multiplatform to share code between platforms. The codebase is split into five modules:

- **[bundle](bundle)**: Hermes bytecode that runs inside official Discord clients. It requires the loaders to run, and is built into them in each release.
- **[core](core)**: Shared Kotlin Multiplatform codebase for the loaders, containing the plugin system, and other shared code.
- **[android](android)**: Android loader and native plugin API, which is an Xposed module loading the Veylcord bundle into Discord.
  - **[android/patches](android/patches)**: [Reseam](https://reseam.app) patches that load the Xposed module into Discord.
- **[launcher](launcher)**: Android app that downloads Discord, puts the loader into it, installs it as a second app, and keeps it up to date ([how it works](docs/launcher.md)).
- **[ios](ios)**: iOS loader, which is a tweak loading the Veylcord bundle into Discord.

URLs shown in the app, such as the source repository and the default plugin repository, are set in [bundle/build.env](bundle/build.env).

## 📄 License

This project is licensed under the GPL-3.0 License. See [LICENSE](LICENSE) for details.

[android/patches](android/patches) is licensed under the AGPL-3.0, see [its license](android/patches/LICENSE) and [notice](android/patches/NOTICE).

Veylcord is a modified version of [Valenced](https://github.com/Valenced/valenced), changed and rebranded in December 2026.
