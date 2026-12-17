import {
    existsSync,
    readFileSync,
    writeFile,
    writeFileSync,
} from '@veylcord/modules/native/fs'
import { pluginStorageDirFor } from '@veylcord/plugins/constants'

/**
 * The files of this plugin.
 *
 * Veylcord's storage for plugins is ready too late, as a theme has to be there
 * before Discord reads its first color.
 */

const PluginId = 'emirassn.better-themes'

const getPath = (name: string) => `${pluginStorageDirFor(PluginId)}/${name}`

/** The content of a JSON file, or nothing if it is missing or broken. */
export function readJson(name: string): unknown {
    try {
        const path = getPath(name)
        return existsSync(path) ? JSON.parse(readFileSync(path)) : undefined
    } catch {
        return
    }
}

export const writeJsonSync = (name: string, value: unknown) =>
    writeFileSync(getPath(name), JSON.stringify(value))

export const writeJson = (name: string, value: unknown) =>
    writeFile(getPath(name), JSON.stringify(value))

/**
 * Writes one after the other, so the last change is what stays.
 *
 * Changes that come while it writes are written together.
 */
export function createWriter(name: string) {
    let latest: unknown
    let writing: Promise<unknown> = Promise.resolve()
    /** Waits for its turn, and writes whatever is the latest then. */
    let next: Promise<void> | undefined

    async function write() {
        next = undefined
        const text = JSON.stringify(latest)
        await writeFile(getPath(name), text)
        // If the phone turns off while it writes, one of the two is still complete
        await writeFile(getPath(getBackupName(name)), text)
    }

    return (value: unknown): Promise<void> => {
        latest = value
        if (!next) {
            next = writing.then(write)
            writing = next.catch(() => {})
        }
        return next
    }
}

export const getBackupName = (name: string) =>
    name.replace('.json', '.backup.json')
