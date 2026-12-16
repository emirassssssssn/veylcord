# Plugins

Veylcord loads two kinds of plugins:

- **Built-in plugins** are part of the bundle, in `bundle/src/plugins`.
- **External plugins** are ZIP files. You install them from a file or from a repository. Their sources are in `bundle/plugins`.

This page explains how to write, build, install, publish, and review an external plugin.

## Built-in plugins

Switch them on in Discord under **Settings** > **Plugins** (in the **Veylcord** section).

| Plugin | What it does | Default |
| --- | --- | --- |
| Silent Typing | Hides from others that you are typing | Off |
| No Reply Mention | Starts replies with the mention turned off | Off |
| Clean Links | Removes tracking parameters, such as `utm_source` and YouTube's `si`, from links in messages you send or edit | Off |
| Staff Settings | Opens Discord's staff settings | On |
| No Track | Blocks Discord's analytics and Sentry | On |

## Write a plugin

You need [Deno](https://deno.land) in the version of `bundle/.dvmrc`. Run every command in the `bundle` folder, and run `deno install` first.

1. Create a folder in `bundle/plugins`, such as `bundle/plugins/typing-log`.
2. Add `manifest.json` and `index.ts` (or `index.tsx`).
3. Run `deno x tsc --noEmit -p plugins` to check the types.
4. Run `deno run plugins` to build every plugin, or `deno run plugins typing-log` to build one.

The result is `dist/plugins/<id>-<version>.zip`.

`bundle/plugins/text-replace` is a complete example. It changes sent messages, stores its settings, and has a settings page.

### manifest.json

```json
{
  "format": 1,
  "id": "yourname.typing-log",
  "name": "Typing Log",
  "description": "Writes to the log when you type.",
  "author": "yourname <123456789012345678> (https://example.com \"Website\")",
  "icon": "KeyboardIcon",
  "version": "1.0.0",
  "dependencies": {
    "veylcord.api": { "version": ">=1.1 <2" },
    "discord": { "version": "*" }
  }
}
```

| Key | Rules |
| --- | --- |
| `id` | Letters, digits, dots, and dashes. Never change it, as settings and updates belong to it. |
| `author` | A name, then Discord user IDs and links if you want. `contributors` is a list of the same. |
| `icon` | The name of a picture in Discord, or a `data:` URL up to 128 KB. Web addresses do not work. |
| `version` | Numbers with dots. A label such as `1.2.0-beta1` marks a version before `1.2.0`. |
| `dependencies` | `veylcord.api` and `discord` are required. Other entries are plugin IDs. Ranges use `<`, `<=`, `=`, `>=`, and `>`, or `*` for any version. `"optional": true` is allowed for other plugins. |

The current version of `veylcord.api` is in `gradle/libs.versions.toml` (`apiVersion`).

### index.ts

```ts
import { withProps } from '@veylcord/modules/finders/filters'
import { lazyModule } from '@veylcord/utils/modules/lazy'

export default plugin({
    start({ cleanup, logger }) {
        logger.log('Hello!')

        const Typing = lazyModule(
            withProps<{
                startTyping(channelId: string): void
            }>('startTyping'),
        )

        cleanup(
            Typing.after('startTyping', result => {
                logger.log('Typing...')
                return result
            }),
        )
    },
})
```

`plugin` and `veylcord` are always there, without an import.

`lazyModule(filter)` finds one of Discord's modules and changes it as soon as Discord loads it:

- `before(name, hook)` changes the arguments. The hook returns the new ones.
- `after(name, hook)` changes the result. The hook returns the new one.
- `instead(name, hook)` replaces the function. The hook gets the arguments and the original function.

Each returns a function that undoes the change. Pass it to `cleanup`, so the plugin can stop without a restart.

### Stages

| Function | When it runs |
| --- | --- |
| `preInit` | Before Discord's first module. Only `modules`, `patcher`, `plugins`, `assets`, and most of `utils` work. |
| `init` | After Discord's first module |
| `start` | When Discord shows its first screen. Use this one unless you need to be earlier. |
| `stop` | When the user switches the plugin off, before the functions passed to `cleanup` |

If you switch a plugin on while Discord runs, all stages run one after the other.

**Do not read the API outside of these functions.** The file itself runs before most of the API exists:

```ts
import { Design } from '@veylcord/discord/design'

// Wrong. Fails with "Cannot access Discord.design API before the init phase".
const { Button } = Design

// Right. Reads it when the component renders.
const Settings = () => <Design.Button text="OK" />
```

### Settings

```tsx
export default plugin<{ jsonStorage: { loud: boolean } }>({
    jsonStorage: { load: true, default: { loud: false } },
    start({ jsonStorage, logger }) {
        logger.log(jsonStorage.cache?.loud)
    },
    SettingsComponent: ({ api }) => {
        const settings = api.jsonStorage.use()
        return (
            <Design.TableSwitchRow
                label="Loud"
                value={settings?.loud ?? false}
                onValueChange={loud => api.jsonStorage.set({ loud })}
            />
        )
    },
})
```

Keep the text of a text input in React's state, and save it from there. `bundle/plugins/text-replace/Settings.tsx` shows how.

### Imports

A plugin can import its own files, `react`, `react-native`, and the public part of `@veylcord/*`. The build refuses everything else and lists what you can import. Type imports are always allowed.

## Install a plugin

On Android:

1. Copy the ZIP file to the phone.
2. Open **Settings** > **Plugins** in Discord, and tap the gear.
3. Tap **Install from file** and choose the ZIP file.
4. Switch the plugin on in the **Plugins** list.

On iOS, install plugins from a repository.

If Discord crashes three times in a row, Veylcord starts it once without the plugins that you switched on. You can switch the broken one off then.

**A plugin can do everything that Discord can do**, including reading your messages and your account's token. Only install plugins from people you trust. Never write plugins that collect tokens or messages.

## Publish in Veylcord's repository

Every Veylcord app has our repository, `https://github.com/veylcord/veylcord/releases/download/plugins/index.json`. Anyone can send a plugin for it. [CONTRIBUTING.md](../CONTRIBUTING.md) has the steps and the rules.

`deno run plugins:check` checks the rules that a computer can check. Add `--base origin/main` to compare with the main branch, as GitHub does for a pull request.

### Review a pull request

The **Check plugins** workflow runs for every pull request. Its summary page lists the plugins, what must be fixed, and lines that need a closer look, such as internet connections and native code.

**A green check does not mean that a plugin is safe.** It finds mistakes and obvious problems. Someone who hides something on purpose can get past it, so read all of the code:

1. If the pull request comes from someone new, GitHub asks before it runs the workflow. Look at the changed files first. A plugin only needs files in its own folder. Be careful if it also changes `.github` or `bundle/scripts`, as it could change the check itself.
2. Read every file of the plugin. Ask about everything that you don't understand.
3. For an update, make sure that it comes from the plugin's author.
4. Download `plugins` from the workflow's summary page, and try the ZIP file on a phone.
5. Merge, and run the **Plugins** workflow under **Actions**. Phones get the plugin with their next update check.

To remove a plugin, delete its folder and run the workflow again. **Phones that already have it keep it.** If it is harmful, also publish a higher version of it that does nothing, and warn the users.

### Set up GitHub

Do this once, in the settings of the repository:

1. Under **Actions** > **General**, choose **Require approval for all external contributors**.
2. Under **Rules** > **Rulesets**, make a rule for the branch `main` that requires a pull request and the status check **Check plugins**. The check appears in the list after it ran once. Add yourself to the bypass list if you want to push without a pull request. The **Release** workflow can't push the new version number to `main` with this rule, so raise it there before you run the workflow.
3. Run the **Plugins** workflow once. Until then, the app finds no repository at the address above.

## Publish your own repository

A repository is a folder on a web server with the ZIP files and an `index.json`. Veylcord checks the size and the SHA-256 digest of each file before it installs it, and updates plugins from there.

Write the name of the repository into `bundle/plugins/repository.json`. Then build the plugins with the address of the folder:

```sh
deno run plugins --url https://example.com/plugins
```

Upload everything in `dist/plugins`. Users add `https://example.com/plugins/index.json` as **Repository URL** on the page behind the gear.

On GitHub, run the **Plugins** workflow instead. It puts the files into a release named `plugins`. The address is then `https://github.com/<owner>/<name>/releases/download/plugins/index.json`. In a fork, first enable the workflows under **Actions**, and remove the plugins that aren't yours.

For an update, raise the `version` in `manifest.json` and publish again. Never change a version that is already published.

## Tests

| What | Where |
| --- | --- |
| Built-in plugins with modules shaped like the ones in Discord 352.6, through the real patcher and module finder | `bundle/src/plugins/tests` |
| The build, and the script that comes out of it, run by Veylcord's own loader code | `bundle/scripts/external-plugins` |
| The rules for pull requests, with real commits | `check.test.ts` in the same folder |
| Installation from a repository with the code that runs on the phone | `BuiltPluginsTest` in `android` |

Each script is also compiled with Discord's version of Hermes during the build.

Not tested yet: the built-in message plugins, Text Replace, and its settings page on a phone, and the workflows on GitHub.
