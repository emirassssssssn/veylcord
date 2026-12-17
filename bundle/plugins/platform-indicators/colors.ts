import { Tokens } from '@veylcord/discord/common/tokens'
import { Stores } from '@veylcord/discord/flux'
import { processColor } from 'react-native'
import type { Status } from './devices'

/** The status of a device, or the same gray for all of them. */
export type IconColor = Status | 'plain'

const Names: Record<IconColor, string> = {
    online: 'ICON_STATUS_ONLINE',
    idle: 'ICON_STATUS_IDLE',
    dnd: 'ICON_STATUS_DND',
    plain: 'ICON_SUBTLE',
}

/** Follows the theme inside of `Design.createStyles`. */
export const getThemeColor = (color: IconColor) =>
    Tokens.default.colors[Names[color]]

/** The color in the current theme, such as `0xffdc4247`, like in chats. */
export function getColorValue(color: IconColor): number | undefined {
    const { theme } = (Stores as { ThemeStore?: { theme: string } })
        .ThemeStore ?? { theme: 'dark' }
    const value = processColor(
        Tokens.default.internal?.resolveSemanticColor?.(
            theme,
            getThemeColor(color),
        ),
    )
    return typeof value === 'number' ? value : undefined
}
