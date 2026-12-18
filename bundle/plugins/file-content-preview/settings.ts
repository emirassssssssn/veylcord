import type { PluginApi } from '@veylcord/plugins/types'

export interface Storage {
    /** Files look like on computers, with the start of their text. */
    isInChat: boolean
    /** A tap on a text file opens the preview, and not the browser. */
    opensOnTap: boolean
    /** Adds the preview of files to the menu of a message. */
    isInMenu: boolean
    /** Long lines go on below. If not, the text moves to the side. */
    wraps: boolean
    hasNumbers: boolean
    textSize: number
    /** Endings of file names that the user added, such as `abc, xyz`. */
    moreTypes: string
}

export type Settings = PluginApi<{ jsonStorage: Storage }>['jsonStorage']

export const TextSizes = [
    { label: 'Small', size: 10 },
    { label: 'Normal', size: 12 },
    { label: 'Large', size: 14 },
    { label: 'Very large', size: 17 },
    { label: 'Huge', size: 20 },
]

export const Defaults: Storage = {
    isInChat: true,
    opensOnTap: true,
    isInMenu: true,
    wraps: true,
    hasNumbers: false,
    textSize: 12,
    moreTypes: '',
}

/** The next larger or smaller size, if there is one. */
export const getNextSize = (size: number, step: 1 | -1) =>
    TextSizes[TextSizes.findIndex(option => option.size === size) + step]?.size

export const useSettings = (storage: Settings): Storage => ({
    ...Defaults,
    ...storage.use(),
})
