export interface Rule {
    from: string
    to: string
}

/** Punctuation allowed to follow a word. */
const TrailingPunctuationRegex = /[.,:;!?)"']+$/

/** Replaces whole words, keeping the spaces and the punctuation after them. */
export function replaceWords(text: string, rules: Rule[]): string {
    const replacements = new Map<string, string>()
    for (const { from, to } of rules)
        if (from.trim()) replacements.set(from.trim(), to)

    return text
        .split(/(\s+)/)
        .map(word => {
            const exact = replacements.get(word)
            if (exact !== undefined) return exact

            const [punctuation] = TrailingPunctuationRegex.exec(word) ?? []
            if (!punctuation) return word

            const bare = word.slice(0, -punctuation.length)
            const replacement = replacements.get(bare)
            return replacement === undefined ? word : replacement + punctuation
        })
        .join('')
}
