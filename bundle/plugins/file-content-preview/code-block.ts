import { PlainText } from './languages'

/** The start of a file, if there is no picture of it. */
export interface FileText {
    language: string
    lines: string[]
}

/** What fits in a chat without hiding the other messages. */
const Limits = { lines: 12, letters: 900 }

/** Discord ends a block at these, so they get something invisible between. */
const Marks = /`(?=`)/g

/** The text of a message that shows a file as a block of code. */
export function createCodeBlock({ language, lines }: FileText) {
    const text = lines
        .slice(0, Limits.lines)
        .join('\n')
        .slice(0, Limits.letters)
        .trimEnd()
    if (!text) return ''
    return `\`\`\`${language === PlainText ? '' : language}\n${text.replace(Marks, '`\u200b')}\n\`\`\``
}
