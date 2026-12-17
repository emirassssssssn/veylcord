import { compile } from './language/compile'
import type { Base, ColorTables } from './language/palette'
import type { CompiledTheme } from './language/theme'
import type { SavedTheme } from './library'

/**
 * The saved themes, ready to use.
 *
 * That is a lot of work for a phone, so Discord and the pages of this plugin share the result.
 */

interface Compiled {
    tables: ColorTables
    base: Base
    theme: CompiledTheme
}

/** Saved themes never change, as each change makes a new one. */
const compiled = new WeakMap<SavedTheme, Compiled>()

/** Nothing if it would take some time. */
export function getCompiled(
    saved: SavedTheme,
    tables: ColorTables,
    base: Base,
): CompiledTheme | undefined {
    const known = compiled.get(saved)
    if (known?.tables === tables && known.base === base) return known.theme
}

export function compileSaved(
    saved: SavedTheme,
    tables: ColorTables,
    base: Base,
): CompiledTheme {
    const known = getCompiled(saved, tables, base)
    if (known) return known

    const theme = compile(saved.code, tables, { base })
    compiled.set(saved, { tables, base, theme })
    return theme
}
