import { fromOklab, getContrast, toOklab } from './color'
import type { Hex, Oklab } from './color'

/**
 * Makes nearly all colors of a theme from three.
 *
 * Nearly every color of Discord points to a scale of grays or of blurple.
 * This moves both scales, so everything that belongs together stays together.
 */

/** Discord's own names for its themes, which its color tables use. */
export type DiscordTheme = 'light' | 'dark' | 'darker' | 'midnight'

/** The names that Discord shows. `dark` is not the internal `dark`, which is Ash. */
export const Bases = {
    dark: 'darker',
    ash: 'dark',
    onyx: 'midnight',
    light: 'light',
} as const satisfies Record<string, DiscordTheme>

export type Base = keyof typeof Bases

export interface ColorReference {
    raw: string
    opacity: number
}

/** Colors of Discord by name, and for each of its themes which raw color they are. */
export type SemanticColors = Record<
    string,
    Partial<Record<DiscordTheme, ColorReference>>
>

export interface ColorTables {
    semantic: SemanticColors
    raw: Record<string, Hex>
}

export interface Palette {
    /** Color behind most screens. All grays follow it. */
    background?: Hex
    /** Color of normal text. Follows the background if not set. */
    text?: Hex
    /** Replaces Discord's blurple. */
    accent?: Hex
}

const GrayPattern = /^(NEUTRAL|PRIMARY|PLUM|OPACITY)_\d+$/
const AccentPattern = /^(BLURPLE|BRAND|OPACITY_BLURPLE)_\d+$/

// Where the colors of the palette are in Discord's scales
export const PaletteColors = {
    background: 'BACKGROUND_BASE_LOWER',
    text: 'TEXT_DEFAULT',
    accent: 'CONTROL_PRIMARY_BACKGROUND_DEFAULT',
} as const

/** White text and icons on the accent color. */
const OnAccentColors = [
    'BADGE_PRIMARY_TEXT',
    'CHAT_INPUT_SEND_BUTTON_ICON_ACTIVE_TINT',
    'CHECKBOX_ICON_ACTIVE',
    'CONTROL_PRIMARY_TEXT_DEFAULT',
    'MOBILE_VOICE_MESSAGE_RECORDING_LOCK_ICON_ACTIVE',
]

/** Below this, white is hard to see on the accent color. Blurple has 4.6. */
const MinOnAccentContrast = 2.6
const DarkOnAccent = '#16161a'

/** Text only gets a hint of the background, so it stays easy to read. */
const TextTint = 0.4

interface ScaleColor {
    name: string
    color: Oklab
    /** The part of the color that says how see-through it is. */
    alpha: string
}

/** Discord's own scales, as they are the same for every theme. */
const scales = new WeakMap<
    ColorTables['raw'],
    Record<'gray' | 'accent', ScaleColor[]>
>()

function getScales(raw: ColorTables['raw']) {
    const known = scales.get(raw)
    if (known) return known

    const find = (pattern: RegExp) =>
        Object.keys(raw)
            .filter(name => pattern.test(name))
            .map(name => ({
                name,
                color: toOklab(raw[name]!),
                alpha: raw[name]!.slice(7),
            }))
    const found = { gray: find(GrayPattern), accent: find(AccentPattern) }
    scales.set(raw, found)
    return found
}

/** The colors that a palette changes. `tables` has to have Discord's own colors. */
export function getPaletteColors(
    { background, text, accent }: Palette,
    theme: DiscordTheme,
    tables: ColorTables,
) {
    const raw: Record<string, Hex> = {}
    const semantic: Record<string, Hex> = {}

    const find = (name: string): Oklab | undefined => {
        const hex = tables.raw[tables.semantic[name]?.[theme]?.raw ?? '']
        return hex === undefined ? undefined : toOklab(hex)
    }
    const moveScale = (
        scale: 'gray' | 'accent',
        move: (color: Oklab) => Oklab,
    ) => {
        for (const { name, color, alpha } of getScales(tables.raw)[scale])
            raw[name] = fromOklab(move(color)) + alpha
    }

    const ownBackground = find(PaletteColors.background)
    const ownText = find(PaletteColors.text)
    if ((background || text) && ownBackground && ownText) {
        const newBackground = background ? toOklab(background) : ownBackground
        const newText = text
            ? toOklab(text)
            : {
                  l: ownText.l,
                  a: newBackground.a * TextTint,
                  b: newBackground.b * TextTint,
              }

        moveScale('gray', color =>
            moveGray(
                color,
                { background: ownBackground, text: ownText },
                { background: newBackground, text: newText },
            ),
        )
    }

    const ownAccent = accent && find(PaletteColors.accent)
    if (accent && ownAccent) {
        const newAccent = toOklab(accent)
        moveScale('accent', color =>
            moveAccent(color, ownAccent, newAccent),
        )

        if (getContrast('#ffffff', accent) < MinOnAccentContrast)
            for (const name of OnAccentColors)
                if (tables.semantic[name]) semantic[name] = DarkOnAccent
    }

    return { raw, semantic }
}

interface Anchors {
    background: Oklab
    text: Oklab
}

function moveGray({ l }: Oklab, from: Anchors, to: Anchors): Oklab {
    const anchors: [from: number, to: Oklab][] = [
        [from.background.l, to.background],
        [from.text.l, to.text],
    ]
    anchors.sort(([a], [b]) => a - b)

    // Onyx has black as its background, so there is nothing below it
    if (anchors[0]![0] > 0.01) anchors.unshift([0, { l: 0, a: 0, b: 0 }])
    if (anchors.at(-1)![0] < 0.999) anchors.push([1, { l: 1, a: 0, b: 0 }])

    let i = 1
    while (i < anchors.length - 1 && l > anchors[i]![0]) i++

    const [start, x] = anchors[i - 1]!
    const [end, y] = anchors[i]!
    const part = (l - start) / (end - start)

    return {
        l: x.l + (y.l - x.l) * part,
        a: x.a + (y.a - x.a) * part,
        b: x.b + (y.b - x.b) * part,
    }
}

function moveAccent(color: Oklab, from: Oklab, to: Oklab): Oklab {
    const getStrength = ({ a, b }: Oklab) => Math.hypot(a, b)
    const l =
        color.l <= from.l
            ? (color.l / from.l) * to.l
            : 1 - ((1 - color.l) / (1 - from.l)) * (1 - to.l)

    const strength = getStrength(color) / getStrength(from)
    return { l, a: to.a * strength, b: to.b * strength }
}
