import { getAlpha } from '../language/color'
import { Bases } from '../language/palette'
import type { Hex } from '../language/color'
import type {
    Base,
    ColorReference,
    ColorTables,
    DiscordTheme,
} from '../language/palette'
import type { CompiledTheme } from '../language/theme'

/**
 * Puts the colors of a theme into Discord's own color tables.
 *
 * Discord looks colors up there by itself, so its contrast, saturation, and
 * see-through handling all keep working, and no code of Discord is replaced.
 */

/** Colors for single experiments of Discord, which win over the normal ones. */
export type ExperimentTable = Record<
    string,
    Record<string, Partial<Record<DiscordTheme, ColorReference>>>
>

export interface DiscordColors extends ColorTables {
    experiments?: ExperimentTable
}

/** For the parts of the app that aren't JavaScript, such as the messages. */
export interface NativeColors {
    semantic: Partial<Record<DiscordTheme, Record<string, Hex>>>
    raw: Record<string, Hex>
}

export interface ColorEngine {
    /** The colors without the theme, for {@link compile}. Never changes by itself. */
    getTables(): ColorTables
    show(theme: CompiledTheme | null): void
    /**
     * Takes over what something else changed in the meantime, such as the themes of Veylcord.
     *
     * @returns Whether there was a change. Show a theme again then, as it can depend on these colors.
     */
    refresh(): boolean
    /** @param isComplete Also has the colors that nothing changed. */
    getNativeColors(isComplete: boolean): NativeColors
}

/** Semantic colors can only point to a raw color, so each changed one gets its own. */
const Prefix = 'BETTER_THEMES_'

/** Raw colors that plugins made for themselves. */
const PluginNames = /^BETTER_/
/** Raw colors that only exist in JavaScript. */
const OwnNames = /^(BETTER|VEYLCORD)_/

/** The app can't read others. */
const HexPattern = /^#([\da-f]{6}|[\da-f]{8})$/i

const AllThemes = Object.values(Bases)

type Slot = [
    table: Partial<Record<DiscordTheme, ColorReference>>,
    theme: DiscordTheme,
]

export function createColorEngine(tables: DiscordColors): ColorEngine {
    const { raw, semantic } = tables
    const experiments = getOwnExperiments(tables.experiments)

    /** What is in the tables without the theme. */
    let below = copyTables(tables)
    /** What the theme put there, to notice changes from others. */
    const rawChanges = new Map<string, Hex>()
    const changes = new Map<string, { slot: Slot; reference: ColorReference }>()
    /** What was in the place of {@link changes}. */
    const replaced = new Map<string, ColorReference | undefined>()
    let shown: CompiledTheme | null = null

    function setReference(key: string, slot: Slot, reference: ColorReference) {
        const [table, theme] = slot
        if (!replaced.has(key)) replaced.set(key, table[theme])
        table[theme] = reference
        changes.set(key, { slot, reference })
    }

    /** Leaves alone what isn't from the theme anymore. */
    function restore() {
        for (const [name, hex] of rawChanges) {
            if (raw[name] !== hex) continue
            if (Object.hasOwn(below.raw, name)) raw[name] = below.raw[name]!
            else delete raw[name]
        }
        for (const [key, { slot, reference }] of changes) {
            const [table, theme] = slot
            if (table[theme] !== reference) continue
            const old = replaced.get(key)
            if (old) table[theme] = old
            else delete table[theme]
        }
        rawChanges.clear()
        changes.clear()
        replaced.clear()
    }

    function show(theme: CompiledTheme | null) {
        restore()
        shown = theme
        if (!theme) return

        const setRaw = (name: string, hex: Hex) => {
            raw[name] = hex
            rawChanges.set(name, hex)
        }
        for (const [name, hex] of Object.entries(theme.raw)) setRaw(name, hex)

        const base = Bases[theme.base]
        for (const [name, hex] of Object.entries(theme.semantic)) {
            const reference = { raw: Prefix + name, opacity: getAlpha(hex) }
            setRaw(reference.raw, hex)
            setReference(name, [semantic[name]!, base], reference)

            for (const [i, table] of (experiments.get(name) ?? []).entries())
                setReference(`${name}/${i}`, [table, base], reference)
        }
    }

    return {
        getTables: () => below,
        show,

        refresh() {
            const theme = shown
            restore()
            const next = copyTables(tables)
            const isChanged = !isSame(below, next)
            if (isChanged) below = next
            show(theme)
            return isChanged
        },

        getNativeColors(isComplete) {
            const colors: NativeColors = { semantic: {}, raw: {} }
            for (const [name, hex] of Object.entries(raw))
                if (
                    !OwnNames.test(name) &&
                    HexPattern.test(hex) &&
                    (isComplete || hex !== below.raw[name])
                )
                    colors.raw[name] = hex

            for (const theme of AllThemes) {
                const found: Record<string, Hex> = {}
                for (const name of Object.keys(semantic)) {
                    const hex = resolve(tables, name, theme)
                    if (
                        hex &&
                        HexPattern.test(hex) &&
                        (isComplete || hex !== resolve(below, name, theme))
                    )
                        found[name] = hex
                }
                if (Object.keys(found).length) colors.semantic[theme] = found
            }
            return colors
        },
    }
}

/** Those that Discord came with. Others belong to a plugin, which wants them to win. */
function getOwnExperiments(table: ExperimentTable = {}) {
    return new Map(
        Object.entries(table).map(([name, entries]) => [
            name,
            Object.values(entries),
        ]),
    )
}

const copyTables = ({ raw, semantic }: ColorTables): ColorTables => ({
    raw: Object.fromEntries(
        Object.entries(raw).filter(([name]) => !PluginNames.test(name)),
    ),
    semantic: Object.fromEntries(
        Object.entries(semantic).map(([name, color]) => [
            name,
            { ...color },
        ]),
    ),
})

function isSame(a: ColorTables, b: ColorTables): boolean {
    const names = Object.keys(b.raw)
    if (names.length !== Object.keys(a.raw).length) return false
    if (names.some(name => a.raw[name] !== b.raw[name])) return false

    return Object.entries(b.semantic).every(([name, color]) =>
        AllThemes.every(theme => {
            const [x, y] = [a.semantic[name]?.[theme], color[theme]]
            return x?.raw === y?.raw && x?.opacity === y?.opacity
        }),
    )
}

/** The same as Discord does for a color, without its accessibility settings. */
function resolve(
    { raw, semantic }: ColorTables,
    name: string,
    theme: DiscordTheme,
): Hex | undefined {
    const reference = semantic[name]?.[theme]
    const hex = reference && raw[reference.raw]
    if (!hex || reference.opacity >= 1) return hex

    const alpha = Math.round(reference.opacity * 255)
    return hex.slice(0, 7) + alpha.toString(16).padStart(2, '0')
}

/** The name of Discord's theme in a theme of this plugin. */
export const getBase = (theme: string | undefined): Base | undefined =>
    (Object.keys(Bases) as Base[]).find(base => Bases[base] === theme)
