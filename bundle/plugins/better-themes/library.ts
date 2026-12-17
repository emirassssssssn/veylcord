import { createWriter, getBackupName, readJson } from './files'
import { MaxCodeLength } from './language/syntax'

/** The themes that the user has, and which one is on. */

export interface SavedTheme {
    id: string
    code: string
    /** Sites that the user lets this theme load pictures from. */
    hosts: string[]
}

export interface Library {
    active: string | null
    themes: SavedTheme[]
    /** The theme of Discord when it was last open, for themes without a base. */
    base?: string
    /** A theme that was turned off because Discord didn't start with it. */
    blocked?: string
}

const FileName = 'themes.json'
const MaxThemes = 200

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

/** Takes what makes sense from a file, whatever is in it. */
export function readLibrary(value: unknown): Library | undefined {
    if (!isRecord(value) || !Array.isArray(value.themes)) return

    const themes: SavedTheme[] = []
    for (const theme of value.themes.slice(0, MaxThemes)) {
        if (!isRecord(theme)) continue
        const { id, code, hosts } = theme
        if (typeof id !== 'string' || typeof code !== 'string') continue
        if (!id || themes.some(other => other.id === id)) continue
        themes.push({
            id,
            code: code.slice(0, MaxCodeLength),
            hosts: Array.isArray(hosts)
                ? hosts.filter(host => typeof host === 'string')
                : [],
        })
    }

    const isTheme = (id: unknown): id is string =>
        themes.some(theme => theme.id === id)
    const library: Library = {
        active: isTheme(value.active) ? value.active : null,
        themes,
    }
    if (typeof value.base === 'string') library.base = value.base
    if (isTheme(value.blocked)) library.blocked = value.blocked
    return library
}

let library: Library = { active: null, themes: [] }
let write: ReturnType<typeof createWriter> | undefined
const listeners = new Set<() => void>()

/** Has to be synchronous, as Discord reads its colors right after this. */
export function loadLibrary() {
    library = readLibrary(readJson(FileName)) ??
        readLibrary(readJson(getBackupName(FileName))) ?? {
            active: null,
            themes: [],
        }
}

export const getLibrary = () => library

export const getActiveTheme = () =>
    library.themes.find(({ id }) => id === library.active)

export function onLibraryChange(listener: () => void) {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

/** Changes the library at once, and saves it. */
export function updateLibrary(change: Partial<Library>): Promise<void> {
    library = { ...library, ...change }
    for (const listener of [...listeners]) listener()
    write ??= createWriter(FileName)
    return write(library)
}

const createId = () =>
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

/** Adds a theme to the end of the list. */
export async function addTheme(
    code: string,
    hosts: string[] = [],
): Promise<string> {
    if (library.themes.length >= MaxThemes)
        throw new Error(`There can be up to ${MaxThemes} themes`)

    const id = createId()
    await updateLibrary({ themes: [...library.themes, { id, code, hosts }] })
    return id
}

export const changeTheme = (
    id: string,
    change: Partial<Omit<SavedTheme, 'id'>>,
) =>
    updateLibrary({
        themes: library.themes.map(theme =>
            theme.id === id ? { ...theme, ...change } : theme,
        ),
    })

export const deleteTheme = (id: string) =>
    updateLibrary({
        themes: library.themes.filter(theme => theme.id !== id),
        active: library.active === id ? null : library.active,
        blocked: library.blocked === id ? undefined : library.blocked,
    })

export const chooseTheme = (id: string | null) =>
    updateLibrary({ active: id, blocked: undefined })
