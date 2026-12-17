import { getOpacity } from './color'

/** The sizes that the settings have, in the unit of React Native. */
export interface Sizes {
    radius: number
    border: number
    sideSpace: number
    paddingX: number
    paddingY: number
    contentGap: number
    buttonSize: number
    iconSize: number
    buttonGap: number
    buttonRadius: number
    sendRadius: number
    maxHeight: number
}

export type SizeName = keyof Sizes

export interface Colors {
    background: string
    border: string
    activeBorder: string
    text: string
    placeholder: string
    icon: string
    activeIcon: string
    buttonBackground: string
    sendBackground: string
    sendIcon: string
}

export type ColorName = keyof Colors

export interface Look {
    sizes: Partial<Sizes>
    colors: Partial<Colors>
    isFadeHidden: boolean
}

export interface SizeInfo {
    label: string
    min: number
    max: number
    /** What Discord 352 uses. */
    discord: number
}

export const SizeInfos: Record<SizeName, SizeInfo> = {
    radius: { label: 'Corners of the bar', min: 0, max: 30, discord: 16 },
    border: { label: 'Border of the bar', min: 0, max: 4, discord: 1 },
    sideSpace: { label: 'Space beside the bar', min: 0, max: 32, discord: 16 },
    paddingX: { label: 'Space inside, sides', min: 0, max: 24, discord: 12 },
    paddingY: { label: 'Space inside, height', min: 0, max: 20, discord: 10 },
    contentGap: {
        label: 'Space around the text',
        min: 0,
        max: 20,
        discord: 8,
    },
    buttonSize: { label: 'Size of the buttons', min: 24, max: 48, discord: 32 },
    iconSize: { label: 'Size of the icons', min: 14, max: 32, discord: 20 },
    buttonGap: {
        label: 'Space between buttons',
        min: 0,
        max: 20,
        discord: 10,
    },
    buttonRadius: {
        label: 'Corners of the buttons',
        min: 0,
        max: 24,
        discord: 8,
    },
    sendRadius: {
        label: 'Corners of the send button',
        min: 0,
        max: 26,
        discord: 8,
    },
    maxHeight: {
        label: 'Tallest text box',
        min: 60,
        max: 320,
        discord: 200,
    },
}

export const ColorLabels: Record<ColorName, string> = {
    background: 'Bar',
    border: 'Border',
    activeBorder: 'Border while you write',
    text: 'Text',
    placeholder: 'Placeholder',
    icon: 'Icons',
    activeIcon: 'Icon of an open menu',
    buttonBackground: 'Behind the buttons',
    sendBackground: 'Send button',
    sendIcon: 'Send icon',
}

/** The bar is a bit higher than its buttons, as the send button is bigger. */
const SendExtraWidth = 8
const SendExtraHeight = 4

/** Sizes that the emoji button can have. Discord only knows their names. */
const IconSizeNames: [size: number, name: string][] = [
    [14, 'small14'],
    [16, 'refreshSmall16'],
    [20, 'small20'],
    [24, 'medium'],
    [32, 'large'],
]

function getIconSizeName(size: number) {
    let best = IconSizeNames[0]!
    for (const entry of IconSizeNames)
        if (Math.abs(entry[0] - size) < Math.abs(best[0] - size)) best = entry
    return best[1]
}

export type SizeTokens = Record<string, number | string>

/** Discord's own names for the sizes. It computes the rest of the bar from them. */
export function getSizeTokens({ sizes, isFadeHidden }: Look): SizeTokens {
    const tokens: SizeTokens = {}
    const set = (name: string, value: number | string | undefined) => {
        if (value !== undefined) tokens[`CHAT_INPUT_${name}`] = value
    }

    set('FLOATING_BORDER_RADIUS', sizes.radius)
    set('FLOATING_ACCESSORY_BORDER_WIDTH', sizes.border)
    set('CONTAINER_HORIZONTAL_PADDING', sizes.sideSpace)
    set('FLOATING_CONTENT_PADDING_HORIZONTAL', sizes.paddingX)
    set('FLOATING_CONTENT_PADDING_VERTICAL', sizes.paddingY)
    set('FLOATING_CONTENT_GAP', sizes.contentGap)
    set('ACTION_BUTTON_GAP', sizes.buttonGap)

    const { buttonSize, iconSize } = sizes
    if (buttonSize !== undefined) {
        set('ACTION_BUTTON_SIZE', buttonSize)
        set('SEND_BUTTON_WIDTH', buttonSize + SendExtraWidth)
        set('SEND_BUTTON_HEIGHT', buttonSize + SendExtraHeight)
    }
    if (iconSize !== undefined) {
        set('ACTION_ICON_PIXEL_SIZE', iconSize)
        set('ICON_SIZE', getIconSizeName(iconSize))
    }

    if (isFadeHidden) {
        set('FLOATING_SCRIM_GRADIENT_HEIGHT', 0)
        set('FLOATING_SCRIM_GRADIENT_HEIGHT_AT_BOTTOM', 0)
        set('FLOATING_INLINE_FULL_GRADIENT_HEIGHT', 0)
    }

    return tokens
}

const ColorTokens: Partial<Record<ColorName, readonly string[]>> = {
    background: [
        'MOBILE_CHATINPUT_BACKGROUND_DEFAULT',
        'MOBILE_CHATINPUT_BACKGROUND_ACTIVE',
    ],
    border: ['MOBILE_CHATINPUT_BORDER_DEFAULT'],
    activeBorder: ['MOBILE_CHATINPUT_BORDER_ACTIVE'],
    icon: [
        'CHAT_INPUT_ACTION_BUTTON_ICON_DEFAULT_TINT',
        'CHAT_INPUT_ICON_DEFAULT_TINT',
    ],
    activeIcon: ['CHAT_INPUT_ACTION_ICON_ACTIVE_TINT'],
    sendBackground: ['CHAT_INPUT_SEND_BUTTON_ACTIVE_BACKGROUND'],
    sendIcon: ['CHAT_INPUT_SEND_BUTTON_ICON_ACTIVE_TINT'],
}

/** Other parts of the bar use these too, so they are only changed for the text box. */
const TextColorTokens: Partial<Record<ColorName, readonly string[]>> = {
    text: ['TEXT_DEFAULT'],
    placeholder: ['TEXT_MUTED'],
}

function getColorTokens(
    colors: Partial<Colors>,
    names: typeof ColorTokens,
): Record<string, string> {
    const tokens: Record<string, string> = {}
    for (const name of Object.keys(names) as ColorName[]) {
        const color = colors[name]
        if (color) for (const token of names[name]!) tokens[token] = color
    }
    return tokens
}

/** What Discord gives to a size to find out its value. */
export interface SizeContext {
    enabledExperiments?: readonly string[] | null
}

export interface TokenTables {
    /** Discord's sizes, which can depend on an experiment. */
    sizes: Record<string, { resolve(context: SizeContext): unknown } | undefined>
    raw: Record<string, string>
    /** Colors that only count while an experiment is on. Discord has no more than this for it. */
    colors?: Record<string, Record<string, object> | undefined>
}

export interface Markers {
    /** For the whole bar. */
    bar?: string
    /** Only for the text box. */
    text?: string
}

export interface LookEngine {
    /** Names of experiments that make Discord draw the bar with this look. */
    getMarkers(look: Look): Markers
    dispose(): void
}

const Prefix = 'better-chatbox'
const Themes = ['light', 'dark', 'darker', 'midnight']

/**
 * Gives the bar its own sizes and colors, without touching the rest of the app.
 *
 * Discord looks up sizes and colors with the list of experiments of the place they are used in.
 * So each look gets an experiment that only exists around the chat bar.
 *
 * @param patch Replaces a function until the returned function is called.
 */
export function createLookEngine(
    { sizes, raw, colors }: TokenTables,
    patch: <T extends object, K extends keyof T & string>(
        target: T,
        key: K,
        hook: (args: any[], original: (...args: any[]) => any) => any,
    ) => () => void,
): LookEngine {
    const markers = new Map<string, string>()
    const sizeLooks = new Map<string, SizeTokens>()
    const patched = new Map<string, () => void>()
    const addedRaw: string[] = []
    const addedColors: [color: string, marker: string][] = []

    function patchSize(name: string) {
        const token = sizes[name]
        if (!token || patched.has(name)) return

        patched.set(
            name,
            patch(token, 'resolve', (args, original) => {
                const context: SizeContext | undefined = args[0]
                for (const experiment of context?.enabledExperiments ?? []) {
                    const value = sizeLooks.get(experiment)?.[name]
                    if (value !== undefined) return value
                }
                return original(...args)
            }),
        )
    }

    function addColor(name: string, marker: string, hex: string) {
        if (!colors) return

        const rawName = `${marker}-${name}`.toUpperCase().replaceAll('-', '_')
        raw[rawName] = hex.slice(0, 7)
        addedRaw.push(rawName)

        const opacity = getOpacity(hex)
        const entry: Record<string, object> = { gradient: {} }
        for (const theme of Themes) {
            entry[theme] = { raw: rawName, opacity }
            // Themes with a gradient look here instead
            ;(entry.gradient as Record<string, object>)[theme] = {
                color: rawName,
                opacity,
            }
        }

        colors[name] ??= {}
        colors[name][marker] = entry
        addedColors.push([name, marker])
    }

    function getMarker(
        kind: string,
        sizeTokens: SizeTokens,
        colorTokens: Record<string, string>,
    ) {
        const isEmpty =
            !Object.keys(sizeTokens).length && !Object.keys(colorTokens).length
        if (isEmpty) return

        const key = JSON.stringify([kind, sizeTokens, colorTokens])
        const known = markers.get(key)
        if (known) return known

        const marker = `${Prefix}-${kind}-${markers.size + 1}`
        markers.set(key, marker)

        sizeLooks.set(marker, sizeTokens)
        for (const name of Object.keys(sizeTokens)) patchSize(name)
        for (const [name, hex] of Object.entries(colorTokens))
            addColor(name, marker, hex)

        return marker
    }

    return {
        getMarkers: look => ({
            bar: getMarker(
                'bar',
                getSizeTokens(look),
                getColorTokens(look.colors, ColorTokens),
            ),
            text: getMarker(
                'text',
                {},
                getColorTokens(look.colors, TextColorTokens),
            ),
        }),

        dispose() {
            for (const unpatch of patched.values()) unpatch()
            for (const name of addedRaw) delete raw[name]
            for (const [name, marker] of addedColors)
                delete colors?.[name]?.[marker]

            patched.clear()
            markers.clear()
            sizeLooks.clear()
            addedRaw.length = 0
            addedColors.length = 0
        },
    }
}

export interface Preset {
    name: string
    description: string
    look: Partial<Look>
}

export const Presets: readonly Preset[] = [
    {
        name: 'Pill',
        description: 'Round corners and a round send button',
        look: {
            sizes: {
                radius: 28,
                buttonRadius: 16,
                sendRadius: 18,
                paddingX: 10,
                paddingY: 8,
            },
        },
    },
    {
        name: 'Compact',
        description: 'More room for the chat',
        look: {
            sizes: {
                radius: 12,
                sideSpace: 8,
                paddingX: 8,
                paddingY: 4,
                contentGap: 6,
                buttonSize: 28,
                iconSize: 18,
                buttonGap: 6,
            },
        },
    },
    {
        name: 'Large',
        description: 'Easier to hit',
        look: {
            sizes: {
                radius: 20,
                paddingX: 12,
                paddingY: 12,
                buttonSize: 40,
                iconSize: 24,
                buttonGap: 8,
                sendRadius: 12,
            },
        },
    },
    {
        name: 'Docked',
        description: 'From edge to edge, like in older versions of Discord',
        look: {
            sizes: { radius: 0, border: 0, sideSpace: 0, paddingX: 12 },
            isFadeHidden: true,
        },
    },
    {
        name: 'Outline',
        description: 'A thicker border',
        look: { sizes: { radius: 18, border: 2 } },
    },
]
