import { Tokens } from '@veylcord/discord/common/tokens'
import { Stores } from '@veylcord/discord/flux'
import { processColor } from 'react-native'
import { getPalette } from './palette'
import { ScrollbarColor } from './styles'
import type { Palette } from './palette'

export interface CardColors {
    area: string
    footer: string
    border: string
    text: string
    name: string
    about: string
    icon: string
    scrollbar: string
    kinds: Palette
}

/** Discord's dark colors, if a theme has something unknown. */
const Defaults = {
    BACKGROUND_BASE_LOWEST: '#121214',
    BACKGROUND_SURFACE_HIGH: '#242429',
    BORDER_SUBTLE: '#2d2d33',
    TEXT_CODE: '#e3e4e6',
    TEXT_DEFAULT: '#dfe0e2',
    TEXT_MUTED: '#94959c',
    ICON_DEFAULT: '#dfe0e2',
}

/** The colors of the current theme, as pictures don't follow it. */
export function getCardColors(): CardColors {
    const theme = (Stores as { ThemeStore?: { theme: string } }).ThemeStore
        ?.theme
    const { colors, internal } = Tokens.default
    const get = (name: keyof typeof Defaults): string => {
        try {
            return internal.resolveSemanticColor(theme, colors[name])
        } catch {
            return Defaults[name]
        }
    }

    const area = get('BACKGROUND_BASE_LOWEST')
    return {
        area,
        footer: get('BACKGROUND_SURFACE_HIGH'),
        border: get('BORDER_SUBTLE'),
        text: get('TEXT_CODE'),
        name: get('TEXT_DEFAULT'),
        about: get('TEXT_MUTED'),
        icon: get('ICON_DEFAULT'),
        scrollbar: ScrollbarColor,
        kinds: getPalette(Number(processColor(area))),
    }
}
