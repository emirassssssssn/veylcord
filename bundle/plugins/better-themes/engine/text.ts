import { mergeRules } from '../language/theme'
import { replaceFont } from './fonts'
import type { CompiledTheme } from '../language/theme'

/** A kind of text of Discord, such as `text-md/medium`. */
export interface TextStyle {
    fontFamily?: string
    fontSize?: number
    lineHeight?: number
    letterSpacing?: number
    textTransform?: string
    [prop: string]: unknown
}

export type TextStyles = Record<string, TextStyle>

export interface TextEngine {
    /** Discord makes its kinds of text once, so they change in their place. */
    install(styles: TextStyles): void
    show(text: CompiledTheme['text'] | null): void
    /** All kinds as Discord has them. Empty until it made them. */
    getDiscordStyles(): TextStyles
}

export function createTextEngine(): TextEngine {
    let styles: TextStyles = {}
    let originals: TextStyles = {}
    let shown: CompiledTheme['text'] | null = null

    function update() {
        for (const [name, original] of Object.entries(originals))
            styles[name] = shown
                ? changeText(name, original, shown)
                : original
    }

    return {
        install(next) {
            styles = next
            originals = { ...next }
            if (shown) update()
        },
        show(text) {
            const hadText = shown !== null
            shown = text
            if (text || hadText) update()
        },
        getDiscordStyles: () => originals,
    }
}

function changeText(
    name: string,
    original: TextStyle,
    text: CompiledTheme['text'],
): TextStyle {
    const { scale = 1, letterSpacing } = text
    const rule = mergeRules(text.rules, name)

    const font = replaceFont(original.fontFamily, {
        family: rule.family?.(original.fontFamily) ?? text.family,
        codeFamily: rule.family?.(original.fontFamily) ?? text.codeFamily,
    })
    const style: TextStyle = { ...original, ...font }

    const { fontSize, lineHeight } = original
    if (fontSize !== undefined) {
        style.fontSize = round(rule.size?.(fontSize) ?? fontSize * scale)
        // Lines that stay as high would cut off bigger letters
        if (lineHeight !== undefined)
            style.lineHeight = round(lineHeight * (style.fontSize / fontSize))
    }
    const height = rule.lineHeight?.(lineHeight)
    if (height !== undefined) style.lineHeight = height

    const space =
        rule.letterSpacing?.(original.letterSpacing ?? 0) ?? letterSpacing
    if (space !== undefined) style.letterSpacing = space

    const isUppercase = rule.uppercase?.(original.textTransform)
    if (isUppercase !== undefined)
        style.textTransform = isUppercase ? 'uppercase' : 'none'

    return style
}

const round = (value: number) => Math.round(value * 100) / 100
