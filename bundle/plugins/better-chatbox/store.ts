import { readSettings } from './settings'
import type { PluginApi } from '@veylcord/plugins/types'
import type { Settings } from './settings'

/** A saved file can have anything in it, so everything goes through {@link readSettings}. */
export type SavedSettings = Partial<Settings>

export type Storage = PluginApi<{ jsonStorage: SavedSettings }>['jsonStorage']

/** Changes the settings. Uses the newest ones, so quick changes don't undo each other. */
export async function updateSettings(
    storage: Storage,
    change: (settings: Settings) => Settings,
) {
    const saved = storage.cache ?? (await storage.get())
    await storage.set(change(readSettings(saved)), true)
}
