import { install } from './install'
import SettingsPage from './SettingsPage'
import type { SavedSettings } from './store'

export default plugin<{ jsonStorage: SavedSettings }>({
    jsonStorage: { load: true, default: {} },
    start({ cleanup, jsonStorage, logger }) {
        cleanup(install(jsonStorage, e => logger.error(e)))
    },
    SettingsComponent: SettingsPage,
})
