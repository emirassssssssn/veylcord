import { blend, parseHex, setAlpha } from './language/color'
import { SectionNames } from './language/compile'
import { quote, toName } from './language/edit'
import { getHost, parseUrl } from './language/evaluate'
import { Bases } from './language/palette'
import { MaxCodeLength, parse } from './language/syntax'
import type { Hex } from './language/color'
import type { ColorTables } from './language/palette'

/**
 * Makes theme code out of what people share.
 *
 * Knows theme code, the JSON themes of Veylcord, and those of Vendetta, Revenge, and Bunny.
 */

export interface ImportedTheme {
    code: string
    /** What the user should know about it. */
    notes: string[]
}

/** The text has nothing that is a theme. The message is for the user. */
export class ImportError extends Error {}

type Json = Record<string, unknown>

const isRecord = (value: unknown): value is Json =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

/** Names that Discord gave up, and what does the same job now. */
const NewNames: Readonly<Record<string, readonly string[]>> = {
    BACKGROUND_PRIMARY: ['BACKGROUND_BASE_LOWER', 'CHANNEL_BACKGROUND_DEFAULT'],
    BACKGROUND_MOBILE_PRIMARY: ['BACKGROUND_BASE_LOWER'],
    BACKGROUND_SECONDARY: ['BACKGROUND_BASE_LOW'],
    BACKGROUND_MOBILE_SECONDARY: ['BACKGROUND_BASE_LOW'],
    BACKGROUND_TERTIARY: ['BACKGROUND_BASE_LOWEST'],
    BACKGROUND_FLOATING: ['BACKGROUND_SURFACE_HIGHEST', 'MODAL_BACKGROUND'],
    BACKGROUND_NESTED_FLOATING: ['BACKGROUND_SURFACE_HIGH'],
    BACKGROUND_MODIFIER_ACCENT: ['BORDER_SUBTLE'],
    BACKGROUND_MODIFIER_ACTIVE: ['INTERACTIVE_BACKGROUND_ACTIVE'],
    BACKGROUND_MODIFIER_HOVER: ['INTERACTIVE_BACKGROUND_HOVER'],
    BACKGROUND_MODIFIER_SELECTED: ['INTERACTIVE_BACKGROUND_SELECTED'],
    BACKGROUND_MESSAGE_HOVER: ['MESSAGE_BACKGROUND_HOVER'],
    BG_BASE_PRIMARY: ['BACKGROUND_BASE_LOWER'],
    BG_BASE_SECONDARY: ['BACKGROUND_BASE_LOW'],
    BG_BASE_TERTIARY: ['BACKGROUND_BASE_LOWEST'],
    BG_SURFACE_OVERLAY: ['BACKGROUND_SURFACE_HIGH'],
    CARD_PRIMARY_BG: ['CARD_BACKGROUND_DEFAULT'],
    CHANNEL_TEXT_AREA_PLACEHOLDER: ['INPUT_PLACEHOLDER_TEXT_DEFAULT'],
    CHAT_BACKGROUND: ['CHANNEL_BACKGROUND_DEFAULT'],
    HEADER_PRIMARY: ['TEXT_STRONG', 'MOBILE_TEXT_HEADING_PRIMARY'],
    HEADER_SECONDARY: ['TEXT_SUBTLE'],
    HEADER_MUTED: ['TEXT_MUTED'],
    INTERACTIVE_NORMAL: ['INTERACTIVE_TEXT_DEFAULT', 'INTERACTIVE_ICON_DEFAULT'],
    INTERACTIVE_HOVER: ['INTERACTIVE_TEXT_HOVER', 'INTERACTIVE_ICON_HOVER'],
    INTERACTIVE_ACTIVE: ['INTERACTIVE_TEXT_ACTIVE', 'INTERACTIVE_ICON_ACTIVE'],
    ICON_PRIMARY: ['ICON_STRONG'],
    ICON_SECONDARY: ['ICON_SUBTLE'],
    REDESIGN_BUTTON_PRIMARY_BACKGROUND: ['CONTROL_PRIMARY_BACKGROUND_DEFAULT'],
    REDESIGN_BUTTON_SECONDARY_BACKGROUND: [
        'CONTROL_SECONDARY_BACKGROUND_DEFAULT',
    ],
    TEXT_NORMAL: ['TEXT_DEFAULT'],
    TEXT_DANGER: ['TEXT_FEEDBACK_CRITICAL'],
    TEXT_POSITIVE: ['TEXT_FEEDBACK_POSITIVE'],
    TEXT_WARNING: ['TEXT_FEEDBACK_WARNING'],
    TOAST_BG: ['MOBILE_TOAST_BACKGROUND_DEFAULT'],
}

/** Where old themes have the three colors that everything else can be made from. */
const PaletteSources = {
    background: {
        semantic: ['BACKGROUND_PRIMARY', 'BACKGROUND_MOBILE_PRIMARY'],
        raw: ['PRIMARY_600', 'PRIMARY_DARK_600'],
    },
    text: { semantic: ['TEXT_NORMAL', 'TEXT_DEFAULT'], raw: [] },
    accent: {
        semantic: ['REDESIGN_BUTTON_PRIMARY_BACKGROUND'],
        raw: ['BRAND_500', 'BRAND_560', 'BRAND_NEW_500'],
    },
} as const

/** Reads a theme from its text. */
export function importTheme(text: string, tables: ColorTables): ImportedTheme {
    // People often share code in a code block
    const content = text
        .trim()
        .replace(/^```[a-z]*[ \t]*\r?\n?/i, '')
        .replace(/```$/, '')
        .replace(/\r\n?/g, '\n')
        .trim()
    if (!content) throw new ImportError('There is no text to add.')

    if (content.startsWith('{')) return importJson(content, tables)

    if (content.length > MaxCodeLength)
        throw new ImportError('The text is too long for a theme.')
    const isTheme = parse(content).items.some(
        item =>
            item.type === 'block' &&
            (SectionNames as readonly string[]).includes(item.names[0]!),
    )
    if (!isTheme) throw new ImportError('The text is not a theme.')
    return { code: `${content}\n`, notes: [] }
}

function importJson(text: string, tables: ColorTables): ImportedTheme {
    let json: unknown
    try {
        json = JSON.parse(text)
    } catch {
        throw new ImportError('The text is not a theme.')
    }
    if (!isRecord(json)) throw new ImportError('The text is not a theme.')

    // Some apps save themes with more around them
    const data = isRecord(json.data) ? json.data : json
    if (data.format === 1) return importVeylcord(data, tables)
    if (isRecord(data.main)) return importBunny(data, tables)
    if (isRecord(data.semanticColors) || isRecord(data.rawColors))
        return importVendetta(data, tables)
    throw new ImportError('This kind of theme is not known.')
}

/// FORMATS

/** https://github.com/veylcord/veylcord, docs/themes.md */
function importVeylcord(data: Json, tables: ColorTables) {
    const theme = new ThemeWriter(data, tables)
    theme.addInfo('base', data.base)
    theme.addPalette(data.palette)
    theme.addSemantic(data.colors, toHex)
    theme.addRaw(data.raw, toHex)
    return theme.finish()
}

function importVendetta(data: Json, tables: ColorTables) {
    const theme = new ThemeWriter(data, tables)
    // Each color is a list, with the dark one first
    const readFirst = (value: unknown) =>
        toHex(Array.isArray(value) ? value[0] : value)

    theme.addInfo('base', 'dark')
    theme.guessPalette(data.semanticColors, data.rawColors, readFirst)
    theme.addSemantic(data.semanticColors, readFirst)
    theme.addRaw(data.rawColors, readFirst)
    theme.addBackground(data.background)
    return theme.finish()
}

/** https://github.com/bunny-mod/Bunny, color spec 3 */
function importBunny(data: Json, tables: ColorTables) {
    const main = data.main as Json
    const theme = new ThemeWriter(
        { ...data, ...(isRecord(data.display) ? data.display : {}) },
        tables,
    )

    const readColor = (value: unknown): Hex | undefined => {
        if (!isRecord(value)) return toHex(value)
        const { type, value: content, opacity } = value
        const hex =
            type === 'raw' && typeof content === 'string'
                ? (toHex(isRecord(main.raw) ? main.raw[content] : undefined) ??
                  tables.raw[content])
                : toHex(content)
        return hex && typeof opacity === 'number' && opacity >= 0 && opacity < 1
            ? setAlpha(hex, opacity)
            : hex
    }

    theme.addInfo('base', main.type === 'light' ? 'light' : 'dark')
    theme.guessPalette(main.semantic, main.raw, readColor)
    theme.addSemantic(main.semantic, readColor)
    theme.addRaw(main.raw, readColor)
    theme.addBackground(main.background)
    return theme.finish()
}

/// WRITING

/** Some have `#RRGGBB`, others `rgba(0, 0, 0, 0.5)` or just `transparent`. */
function toHex(value: unknown): Hex | undefined {
    if (typeof value !== 'string') return
    const text = value.trim()
    if (text.startsWith('#')) return parseHex(text)
    if (text === 'transparent') return '#00000000'

    const match =
        /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(
            text,
        )
    if (!match) return
    const channels = match.slice(1, 4).map(Number)
    if (channels.some(channel => channel > 255)) return
    const hex = channels
        .map(channel => channel.toString(16).padStart(2, '0'))
        .join('')
    const alpha = Math.min(1, Number(match[4] ?? 1))
    return setAlpha(`#${hex}`, Number.isNaN(alpha) ? 1 : alpha)
}

const NamePattern = /^[A-Z][A-Z0-9_]{0,79}$/
const InfoLengths: Record<string, number> = {
    name: 40,
    author: 40,
    description: 200,
    version: 20,
}

type ReadColor = (value: unknown) => Hex | undefined

class ThemeWriter {
    private blocks = new Map<string, string[]>()
    private notes: string[] = []
    private unknown = 0

    constructor(
        data: Json,
        private tables: ColorTables,
    ) {
        this.addInfo('name', data.name ?? 'Imported theme')
        this.addInfo('author', readAuthor(data))
        this.addInfo('description', data.description)
        this.addInfo('version', data.version)
    }

    private add(block: string, name: string, value: string) {
        const lines = this.blocks.get(block) ?? []
        this.blocks.set(block, lines)
        lines.push(`${toName(name)}: ${value};`)
    }

    addInfo(name: string, value: unknown) {
        if (name === 'base') {
            if (typeof value === 'string' && Object.hasOwn(Bases, value))
                this.add('@theme', name, value)
            return
        }
        const text =
            typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
        if (!text) return
        this.add('@theme', name, quote(text.slice(0, InfoLengths[name])))
    }

    addPalette(palette: unknown) {
        if (!isRecord(palette)) return
        for (const name of ['background', 'text', 'accent']) {
            const hex = toHex(palette[name])
            // The colors of a palette are solid
            if (hex) this.add('palette', name, hex.slice(0, 7))
        }
    }

    /**
     * Old themes only know the colors of an old Discord.
     * A palette from them also gives the new ones a color that fits.
     */
    guessPalette(semantic: unknown, raw: unknown, read: ReadColor) {
        const find = (colors: unknown, names: readonly string[]) => {
            if (!isRecord(colors)) return
            for (const name of names) {
                const hex = read(colors[name])
                if (hex) return blend(hex, '#000000')
            }
        }
        const palette: Json = {}
        for (const [name, sources] of Object.entries(PaletteSources))
            palette[name] =
                find(semantic, sources.semantic) ?? find(raw, sources.raw)
        this.addPalette(palette)
    }

    addSemantic(colors: unknown, read: ReadColor) {
        if (!isRecord(colors)) return
        const { semantic } = this.tables
        const isKnown = (name: string) =>
            !Object.keys(semantic).length || Object.hasOwn(semantic, name)

        // What has its new name already says more than a replacement
        const found = new Map<string, Hex>()
        const replaced = new Map<string, Hex>()
        for (const [name, value] of Object.entries(colors)) {
            const hex = NamePattern.test(name) ? read(value) : undefined
            if (!hex) continue
            const names = isKnown(name)
                ? [name]
                : Object.hasOwn(NewNames, name)
                  ? NewNames[name]!.filter(isKnown)
                  : []
            if (!names.length) this.unknown++
            for (const other of names)
                (other === name ? found : replaced).set(other, hex)
        }
        for (const [name, hex] of new Map([...replaced, ...found]))
            this.add('colors', name, hex)
    }

    addRaw(colors: unknown, read: ReadColor) {
        if (!isRecord(colors)) return
        const { raw } = this.tables
        for (const [name, value] of Object.entries(colors)) {
            const hex = NamePattern.test(name) ? read(value) : undefined
            if (!hex) continue
            if (!Object.keys(raw).length || Object.hasOwn(raw, name))
                this.add('raw', name, hex)
            else this.unknown++
        }
    }

    addBackground(background: unknown) {
        if (!isRecord(background)) return
        const { alpha, blur, url } = background
        const address = typeof url === 'string' ? parseUrl(url.trim()) : undefined
        if (!address) return

        this.add('chat', 'image', `url(${quote(address)})`)
        // It says how strong the picture is, and this how strong the color over it is
        if (typeof alpha === 'number' && alpha >= 0 && alpha <= 1)
            this.add('chat', 'dim', `${Math.round((1 - alpha) * 100)}%`)
        if (typeof blur === 'number' && blur >= 0 && blur <= 100)
            this.add('chat', 'blur', `${Math.round(blur)}`)

        const host = getHost(address)
        if (host) this.notes.push(`It has a picture from ${host}.`)
    }

    finish(): ImportedTheme {
        if ([...this.blocks.keys()].every(name => name === '@theme'))
            throw new ImportError(
                'None of the colors of this theme exist in this version of Discord.',
            )

        if (this.unknown)
            this.notes.push(
                `${this.unknown === 1 ? '1 color is' : `${this.unknown} colors are`} left out, as this version of Discord doesn't have ${this.unknown === 1 ? 'it' : 'them'}.`,
            )
        const code = [...this.blocks]
            .map(
                ([name, lines]) =>
                    `${name} {\n${lines.map(line => `    ${line}\n`).join('')}}\n`,
            )
            .join('\n')
        return { code, notes: this.notes }
    }
}

function readAuthor({ author, authors }: Json): string | undefined {
    if (typeof author === 'string') return author
    if (!Array.isArray(authors)) return
    const names = authors.flatMap(one =>
        isRecord(one) && typeof one.name === 'string' ? [one.name] : [],
    )
    return names.join(', ') || undefined
}

/// LINKS

/** More than any real theme needs. */
const MaxDownloadLength = 2_000_000
const DownloadTimeout = 20_000

/** An address that has the theme itself, for a link that shows it on a page. */
export function toDownloadUrl(link: string): string | undefined {
    const text = link.trim()
    if (/\s/.test(text) || !/^https:\/\/[^/]+\/./i.test(text)) return
    return text
        .replace(
            /^https:\/\/github\.com\/([^/]+\/[^/]+)\/(?:blob|raw)\//i,
            'https://raw.githubusercontent.com/$1/',
        )
        .replace(
            /^https:\/\/gist\.github\.com\/([^/]+\/[\da-f]+)\/?$/i,
            'https://gist.githubusercontent.com/$1/raw',
        )
}

/** Gets the text behind a link that the user pasted. */
export async function downloadTheme(url: string): Promise<string> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), DownloadTimeout)
    try {
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok)
            throw new ImportError(`The site answered with ${response.status}.`)
        const text = await response.text()
        if (text.length > MaxDownloadLength)
            throw new ImportError('The file is too big for a theme.')
        return text
    } catch (e) {
        if (e instanceof ImportError) throw e
        throw new ImportError("The link can't be opened.")
    } finally {
        clearTimeout(timer)
    }
}
