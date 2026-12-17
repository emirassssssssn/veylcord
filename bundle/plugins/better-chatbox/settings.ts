import { parseHex } from './color'
import { readLayout } from './layout'
import { ColorLabels, SizeInfos } from './look'
import type { Layout, Side } from './layout'
import type { ColorName, Colors, Look, SizeName, Sizes } from './look'

/** A button that writes a text of the user into the text box. */
export interface TextButton {
    id: string
    name: string
    text: string
    icon: string
}

/** A button of another plugin. */
export interface SeenButton {
    label: string
    side: Side
}

export interface Settings extends Look {
    /** Where the buttons are, or `null` for Discord's own order. */
    layout: Layout | null
    textButtons: TextButton[]
    /** Buttons of other plugins that were in the bar, so the settings can list them. */
    seen: Record<string, SeenButton>
    isVoiceHidden: boolean
    /** Discord can replace the emoji button with an emoji that fits to the text. */
    isSuggestionHidden: boolean
    keepsGift: boolean
    /** Gives the text more room. */
    hidesAdded: boolean
    /** Empty for Discord's own. */
    placeholder: string
}

export const DefaultSettings: Settings = {
    layout: null,
    textButtons: [],
    seen: {},
    isVoiceHidden: false,
    isSuggestionHidden: false,
    keepsGift: false,
    hidesAdded: true,
    placeholder: '',
    sizes: {},
    colors: {},
    isFadeHidden: false,
}

export const DefaultTextIcon = 'TextIcon'
export const MaxTextButtons = 12
const MaxSeenButtons = 30

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

const readText = (value: unknown, limit: number) =>
    typeof value === 'string' ? value.slice(0, limit) : ''

function readTextButtons(saved: unknown): TextButton[] {
    const buttons: TextButton[] = []
    if (!Array.isArray(saved)) return buttons

    for (const button of saved.slice(0, MaxTextButtons)) {
        if (!isObject(button)) continue

        const id = readText(button.id, 40)
        const text = readText(button.text, 2000)
        const isUsable = id.startsWith(TextPrefix) && text !== ''
        if (!isUsable || buttons.some(other => other.id === id)) continue

        buttons.push({
            id,
            text,
            name: readText(button.name, 40) || text.slice(0, 20),
            icon: readText(button.icon, 80) || DefaultTextIcon,
        })
    }
    return buttons
}

function readSeen(saved: unknown) {
    const seen: Record<string, SeenButton> = {}
    if (!isObject(saved)) return seen

    for (const [id, button] of Object.entries(saved).slice(0, MaxSeenButtons))
        if (id.startsWith(PluginPrefix) && isObject(button))
            seen[id] = {
                label: readText(button.label, 80),
                side: button.side === 'right' ? 'right' : 'left',
            }
    return seen
}

function readSizes(saved: unknown) {
    const sizes: Partial<Sizes> = {}
    if (!isObject(saved)) return sizes

    for (const name of Object.keys(SizeInfos) as SizeName[]) {
        const size = saved[name]
        const { min, max } = SizeInfos[name]
        if (typeof size === 'number' && Number.isFinite(size))
            sizes[name] = Math.min(max, Math.max(min, Math.round(size)))
    }
    return sizes
}

function readColors(saved: unknown) {
    const colors: Partial<Colors> = {}
    if (!isObject(saved)) return colors

    for (const name of Object.keys(ColorLabels) as ColorName[]) {
        const color = parseHex(readText(saved[name], 9))
        if (color) colors[name] = color
    }
    return colors
}

/** Accepts everything, as the file can be old, broken, or from somebody else. */
export function readSettings(saved: unknown): Settings {
    const from = isObject(saved) ? saved : {}
    const readSwitch = (name: keyof Settings) => {
        const value = from[name]
        return typeof value === 'boolean'
            ? value
            : (DefaultSettings[name] as boolean)
    }

    return {
        layout: readLayout(from.layout),
        textButtons: readTextButtons(from.textButtons),
        seen: readSeen(from.seen),
        isVoiceHidden: readSwitch('isVoiceHidden'),
        isSuggestionHidden: readSwitch('isSuggestionHidden'),
        keepsGift: readSwitch('keepsGift'),
        hidesAdded: readSwitch('hidesAdded'),
        placeholder: readText(from.placeholder, 100),
        sizes: readSizes(from.sizes),
        colors: readColors(from.colors),
        isFadeHidden: readSwitch('isFadeHidden'),
    }
}

/** Start of the ID of a button that writes a text. */
export const TextPrefix = 'text:'

/** Start of the ID of another plugin's button. */
export const PluginPrefix = 'plugin:'

/** Other plugins only give their button a label, so that is how to know it again. */
export const getPluginButtonId = (label: string | undefined) =>
    PluginPrefix + (label?.trim().slice(0, 80) || 'Button')

const ExportKind = 'better-chatbox'

/** The settings as a text to share. What other plugins the user has stays private. */
export function exportSettings({ seen: _, ...settings }: Settings) {
    const { layout } = settings
    const isShared = (id: string) => !id.startsWith(PluginPrefix)

    return JSON.stringify({
        type: ExportKind,
        ...settings,
        layout: layout && {
            left: layout.left.filter(isShared),
            right: layout.right.filter(isShared),
            hidden: layout.hidden.filter(isShared),
        },
    })
}

/** @throws An error with a message for the user. */
export function importSettings(text: string, current: Settings): Settings {
    let saved: unknown
    try {
        saved = JSON.parse(text)
    } catch {
        throw new Error('The clipboard has no Better Chatbox setup.')
    }

    if (!isObject(saved) || saved.type !== ExportKind)
        throw new Error('The clipboard has no Better Chatbox setup.')

    return { ...readSettings(saved), seen: current.seen }
}
