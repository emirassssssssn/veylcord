import { useMemo } from 'react'
import { createLanguageHighlighter, findLanguage } from './languages'
import { createValue, useValue } from './value'

/** The same for all links to a file, as new links have another end. */
export const getFileKey = (url: string) => url.split(/[?#]/)[0]!

/** The languages that the user chose for files, until Discord restarts. */
export const choices = createValue<Readonly<Record<string, string>>>({})

/** @param id Nothing if the plugin should find the language itself. */
export const chooseLanguage = (url: string, id?: string) =>
    choices.set({ ...choices.get(), [getFileKey(url)]: id as string })

export const getLanguageId = (
    url: string,
    fileName: string,
    firstLine?: string,
) => choices.get()[getFileKey(url)] ?? findLanguage(fileName, firstLine)

/** The language of a file in the preview, and what finds its colors. */
export function useLanguage(url: string, fileName: string, firstLine: string) {
    const choice = useValue(choices)[getFileKey(url)]
    const found = useMemo(
        () => findLanguage(fileName, firstLine),
        [fileName, firstLine],
    )
    const id = choice ?? found
    const highlight = useMemo(() => createLanguageHighlighter(id), [id])
    return { choice, found, highlight }
}
