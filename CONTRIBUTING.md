# Contributing

Thank you for helping Veylcord! Most people come here to send a plugin, so this page is about that. For other changes, open an issue or ask on the [support server](https://discord.gg/D6HCcNKWEB) first.

## Send a plugin

Plugins in [bundle/plugins](bundle/plugins) are in Veylcord's own plugin repository. Everyone with Veylcord can find and install them in the app.

1. Fork this repository, and make a branch.
2. Write your plugin in a new folder in `bundle/plugins`. [docs/plugins.md](docs/plugins.md) explains how.
3. Run these in the `bundle` folder:

   ```sh
   deno install
   deno run plugins:check
   deno x tsc --noEmit -p plugins
   deno run plugins
   ```

4. Install the ZIP from `bundle/dist/plugins` on your phone, and try it.
5. Open a pull request with only your plugin in it.

GitHub then runs the same checks. If one fails, its page says what to fix. After that, a person reads all of the code, and may ask you questions. Your plugin is in the app once we merge and publish it.

## Rules for plugins

### What a plugin must never do

- Read, save, or send the account's token, password, or other sign-in data.
- Collect messages, contacts, or anything else about people, or send it somewhere.
- Send messages, friend requests, or reactions that the user didn't ask for. That includes spam, raids, and bots on a user's account.
- Help to harass, spy on, or deceive others.
- Run code that isn't in the pull request. That includes `eval`, `new Function`, and scripts from the internet.
- Show ads, or ask for money.

### What a plugin needs

- **Readable code**, in TypeScript. No minified or disguised code. The check refuses invisible characters and lines over 500 characters.
- **A reason for every connection.** Only connect to the internet if the plugin can't work without it. List every address in the pull request, and say in the plugin's description that it connects somewhere.
- **An honest description.** It says everything that the plugin does.
- **An ID like `yourname.plugin-name`**, in lowercase. IDs that start with `veylcord.` or `discord.` are only for built-in plugins. The ID can never change.
- **Your name and your Discord user ID** as `author`, so we can reach you.
- **Only its own files:** `.ts`, `.tsx`, `.json`, `.md`, and a `LICENSE`. No packages.
- **A clean stop.** When the user switches it off, it undoes its changes. Pass them to `cleanup`.

### Updates

- Raise `version` with every change. The check refuses a change without it.
- Change only your own plugin. For someone else's, ask its author first, and link to the answer.
- If Discord changes and your plugin breaks, we tell you. If nobody fixes it, we remove it.

### License

By sending a plugin, you publish it under this project's license, the [GPL-3.0](LICENSE). If you use someone else's code, its license has to allow that. Name them in `contributors` or in a `LICENSE` file in your folder.

## When we say no

We can refuse or remove a plugin that breaks these rules, has too little use, or does the same as another. We tell you why. A hidden violation, such as code that takes tokens, means that we don't accept anything from you again, and we warn the users.

## Report a plugin

If a plugin does something that it shouldn't, tell [@emirassn](https://discord.com/users/1237835085206650953) on the [support server](https://discord.gg/D6HCcNKWEB) in a private message. Don't post the details in public before it is removed.
