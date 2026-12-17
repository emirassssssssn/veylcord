import { getModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { afterJSX } from '@veylcord/react/jsx-runtime'
import { createElement } from 'react'
import { BadgesWithIcons, NameWithIcons } from './icons'
import type { PluginApi } from '@veylcord/plugins/types'
import type { FC, ReactElement } from 'react'
import type { ColorValue } from 'react-native'
import type { Storage } from './settings'

type Api = PluginApi<{ jsonStorage: Storage }>

interface GuildTagProps {
    /** Missing in places that show the tag without its user. */
    userId?: string
    /** Only given at the user's own name below the lists. */
    containerStyles?: unknown
    /** Only given on top of a video. */
    textColor?: unknown
}

interface UsernameProps {
    userId?: string | null
    accessibilityRole?: string
    variant?: string
}

interface ProfileBadgeRowsProps {
    userId?: string
    style?: { backgroundColor?: ColorValue }
}

const HeaderVariant = 'redesign/heading-18/semibold'

/** Puts an element of ours around one of Discord. */
function wrap<Props>(
    path: string,
    name: string,
    cleanup: Api['cleanup'],
    getElement: (element: ReactElement<Props>) => ReactElement | undefined,
) {
    cleanup(
        getModuleWithImportedPath<Record<string, FC<Props>>>(path, exports => {
            const component = exports[name]
            if (!component) return

            cleanup(
                afterJSX(
                    component,
                    element => (element && getElement(element)) || element,
                ),
            )
        }),
    )
}

export function addIcons({ cleanup, jsonStorage }: Api) {
    // Discord puts the tag of a server after the name in all of its lists
    wrap<GuildTagProps>(
        'modules/guild_tag/native/GuildTag.tsx',
        'default',
        cleanup,
        element => {
            const { userId, containerStyles, textColor } = element.props
            if (!userId || containerStyles || textColor) return

            return createElement(NameWithIcons, {
                element,
                jsonStorage,
                key: element.key ?? undefined,
                place: 'lists',
                size: 14,
                userId,
            })
        },
    )

    wrap<UsernameProps>(
        'modules/display_name_styles/native/UsernameWithEffects.tsx',
        'default',
        cleanup,
        element => {
            const { userId, accessibilityRole, variant } = element.props
            const isHeader =
                accessibilityRole === 'header' && variant === HeaderVariant
            if (!userId || !isHeader) return

            return createElement(NameWithIcons, {
                element,
                jsonStorage,
                key: element.key ?? undefined,
                place: 'header',
                size: 16,
                style: { marginLeft: 6 },
                userId,
            })
        },
    )

    wrap<ProfileBadgeRowsProps>(
        'modules/user_profile/native/UserProfilePrimaryInfo.tsx',
        'ProfileBadgeRows',
        cleanup,
        element => {
            const { userId, style } = element.props
            if (!userId) return

            return createElement(BadgesWithIcons, {
                backgroundColor: style?.backgroundColor,
                element,
                jsonStorage,
                key: element.key ?? undefined,
                place: 'profiles',
                userId,
            })
        },
    )
}
