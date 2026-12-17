import { readJson, writeJson, writeJsonSync } from './files'

/**
 * Turns a theme off that doesn't let Discord start.
 *
 * Each start writes down that it began, and later that it worked.
 */

const FileName = 'start.json'

/** A user can close Discord very early, so one or two of these mean nothing. */
const MaxFailedStarts = 3

const readStarts = () => {
    const value = readJson(FileName) as { starts?: unknown } | undefined
    return typeof value?.starts === 'number' ? value.starts : 0
}

/** @returns Whether the theme can be shown. */
export function beginStart(): boolean {
    try {
        const starts = readStarts()
        if (starts >= MaxFailedStarts) return false
        writeJsonSync(FileName, { starts: starts + 1 })
    } catch {
        // Without this file there is no guard, and everything else still works
    }
    return true
}

export const finishStart = () => writeJson(FileName, { starts: 0 })
