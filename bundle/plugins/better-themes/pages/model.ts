import { ToastActionCreators } from '@veylcord/discord/actions'
import {
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useReducer,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react'
import * as compiled from '../compiled'
import { getRevision, subscribe } from '../engine/changes'
import { compile } from '../language/compile'
import { getValue, removeValue, setValue } from '../language/edit'
import { changeTheme, getLibrary, onLibraryChange } from '../library'
import {
    getColorTables,
    getCurrentBase,
    getSizes,
    getTextStyles,
} from '../runtime'
import { getIconNames } from './icon-names'
import { getPlaceContext } from './navigation'
import type { Hex } from '../language/color'
import type { Path } from '../language/edit'
import type { CompiledTheme } from '../language/theme'
import type { SavedTheme } from '../library'

/** What the pages know about the themes, and how they change them. */

export const toast = (text: string) =>
    ToastActionCreators.open('BETTER_THEMES', { text })

/** For changes that nothing waits for. */
export function save(change: Promise<unknown>) {
    change.catch(() => toast("This couldn't be saved"))
}

/// DRAWING ONLY WHAT IS NEEDED

/**
 * Reads something that can change.
 *
 * The pages below the one on the screen stay as they are, and catch up once they are back.
 */
function useWhileShown<T>(
    listen: (listener: () => void) => () => void,
    read: () => T,
): T {
    const place = useContext(getPlaceContext())
    const last = useRef<{ value: T }>(undefined)
    const listenAndWait = useCallback(
        (listener: () => void) => {
            const stops = [listen(listener), place.onShow(listener)]
            return () => {
                for (const stop of stops) stop()
            }
        },
        [listen, place],
    )
    const value = useSyncExternalStore(listenAndWait, () =>
        place.isShown() || !last.current ? read() : last.current.value,
    )
    last.current = { value }
    return value
}

export const useLibrary = () => useWhileShown(onLibraryChange, getLibrary)

/** Draws a page again after the look of Discord changed. */
export const useLookChanges = () => useWhileShown(subscribe, getRevision)

/** Always the same function, which does what the latest one does. */
export function useLatest<Args extends unknown[], Result>(
    action: (...args: Args) => Result,
) {
    const latest = useRef(action)
    latest.current = action
    const [stable] = useState(
        () =>
            (...args: Args) =>
                latest.current(...args),
    )
    return stable
}

/// THEMES

export const compileSaved = (saved: SavedTheme): CompiledTheme =>
    compiled.compileSaved(saved, getColorTables(), getCurrentBase())

/**
 * The themes as far as they are ready.
 *
 * Each takes a moment, so the page is there first, and then gets one after the other.
 */
export function useCompiled(themes: readonly SavedTheme[]) {
    const [, update] = useReducer((count: number) => count + 1, 0)
    const result = themes.map(saved =>
        compiled.getCompiled(saved, getColorTables(), getCurrentBase()),
    )
    const next = themes[result.indexOf(undefined)]
    useEffect(() => {
        if (!next) return
        const timer = setTimeout(() => {
            compileSaved(next)
            update()
        })
        return () => clearTimeout(timer)
    })
    return result
}

let checked:
    | { code: string; icons: ReadonlySet<string> | undefined; theme: CompiledTheme }
    | undefined

/** Also finds names that this version of Discord doesn't have. */
export function checkCode(code: string): CompiledTheme {
    const icons = getIconNames()
    if (checked?.code !== code || checked.icons !== icons) {
        const texts = Object.keys(getTextStyles())
        const sizes = getSizes()?.names
        const theme = compile(code, getColorTables(), {
            base: getCurrentBase(),
            known: {
                sizes: sizes && new Set(sizes),
                texts: texts.length ? new Set(texts) : undefined,
                icons,
            },
        })
        checked = { code, icons, theme }
    }
    return checked.theme
}

/** One theme that somebody is working on. */
export interface Editor {
    id: string
    code: string
    hosts: readonly string[]
    theme: CompiledTheme
    isActive: boolean
    get(path: Path, name: string): string | undefined
    /** @param value Nothing takes it out of the theme. */
    set(path: Path, name: string, value: string | undefined): void
    edit(change: (code: string) => string): void
    allow(host: string, isAllowed: boolean): void
}

/** @returns Nothing once the theme is deleted. The same editor until something changes. */
export function useEditor(id: string): Editor | undefined {
    const { active, themes } = useLibrary()
    const saved = themes.find(theme => theme.id === id)
    const isActive = active === id
    return useMemo(
        () => saved && createEditor(saved, isActive),
        [isActive, saved],
    )
}

function createEditor(saved: SavedTheme, isActive: boolean): Editor {
    const { code, hosts, id } = saved

    // A sheet can stay open while something else changes the theme
    const getLatest = () =>
        getLibrary().themes.find(theme => theme.id === id) ?? saved

    function edit(change: (code: string) => string) {
        const { code } = getLatest()
        const next = change(code)
        if (next !== code) save(changeTheme(id, { code: next }))
    }

    return {
        id,
        code,
        hosts,
        // Only worked out for pages that need it
        get theme() {
            return compileSaved(saved)
        },
        isActive,
        get: (path, name) => getValue(code, path, name),
        set: (path, name, value) =>
            edit(code =>
                value === undefined
                    ? removeValue(code, path, name)
                    : setValue(code, path, name, value),
            ),
        edit,
        allow(host, isAllowed) {
            const others = getLatest().hosts.filter(other => other !== host)
            save(
                changeTheme(id, {
                    hosts: isAllowed ? [...others, host] : others,
                }),
            )
        },
    }
}

/// VALUES OF A THEME

const colors = new WeakMap<CompiledTheme, Map<string, Hex | undefined>>()

/** A color of Discord the way a theme has it. */
export function getColor(theme: CompiledTheme, name: string): Hex | undefined {
    let known = colors.get(theme)
    if (!known) colors.set(theme, (known = new Map()))
    if (!known.has(name)) {
        const { value } = theme.read(`color(${name})`)
        known.set(name, value?.type === 'color' ? value.hex : undefined)
    }
    return known.get(name)
}

export const getName = ({ info }: CompiledTheme) => info.name ?? 'No name'
