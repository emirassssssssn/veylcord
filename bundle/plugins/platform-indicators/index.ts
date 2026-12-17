import { addChatIcons } from './chat'
import { addIcons } from './places'
import SettingsPage from './SettingsPage'
import { Defaults } from './settings'
import type { Storage } from './settings'

export default plugin<{ jsonStorage: Storage }>({
    jsonStorage: { load: true, default: Defaults },
    start(api) {
        addIcons(api)
        addChatIcons(api)

        // Lists and chats that are already open stay as they are
        if (api.plugin.startedLate) api.plugin.requireReload()
    },
    stop({ plugin }) {
        plugin.requireReload()
    },
    SettingsComponent: SettingsPage,
})
