/** Discord has one font for each weight, such as `ggsans-Semibold, NotoSans-Semibold`. */
const FontPattern =
    /^(ggsans|ggmono|NotoSans|SourceCodePro|ABCGinto\w*)-(\w+)/

const Weights: Readonly<Record<string, string>> = {
    Normal: '400',
    Medium: '500',
    Semibold: '600',
    Bold: '700',
    ExtraBold: '800',
    Black: '900',
}

export interface FontFamilies {
    family?: string
    codeFamily?: string
}

export interface FontStyle {
    fontFamily: string
    fontWeight?: string
    fontStyle?: 'italic'
}

/** The style for another font that is as bold as the one of Discord. */
export function replaceFont(
    font: unknown,
    { family, codeFamily }: FontFamilies,
): FontStyle | undefined {
    if (typeof font !== 'string') return
    const [, name, variant] = FontPattern.exec(font) ?? []
    if (!name || !variant) return

    const isCode = name === 'ggmono' || name === 'SourceCodePro'
    const fontFamily = isCode ? codeFamily : family
    if (!fontFamily) return

    const style: FontStyle = { fontFamily }
    // A font with a weight in its name has no others
    if (!/-\w+$/.test(fontFamily) || fontFamily.startsWith('sans-serif')) {
        const weight = Weights[variant.replace(/Italic$/, '')]
        if (weight) style.fontWeight = weight
    }
    if (variant.endsWith('Italic')) style.fontStyle = 'italic'
    return style
}
