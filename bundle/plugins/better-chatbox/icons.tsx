import { getAssetIdByName } from '@veylcord/assets'
import { Image } from 'react-native'
import { DefaultTextIcon } from './settings'
import type { ComponentType } from 'react'
import type { ImageStyle, StyleProp } from 'react-native'

type IconComponent = ComponentType<{ style?: StyleProp<ImageStyle> }>

/** Discord has some names twice, and the ones for buttons are PNG pictures. */
export const getIcon = (name: string) =>
    getAssetIdByName(name, 'png') ?? getAssetIdByName(DefaultTextIcon, 'png')

const components = new Map<string, IconComponent>()

/**
 * A component for one of Discord's pictures.
 *
 * Discord loads its own components for icons late, and gives the button's icon its size and color.
 */
export function getIconComponent(name: string): IconComponent {
    let Icon = components.get(name)
    if (!Icon) {
        Icon = ({ style }) => (
            <Image fadeDuration={0} source={getIcon(name)} style={style} />
        )
        components.set(name, Icon)
    }
    return Icon
}

/** Icons to choose from for the user's own buttons. */
export const TextButtonIcons = [
    'TextIcon',
    'ChatIcon',
    'HeartIcon',
    'StarIcon',
    'FireIcon',
    'SparklesIcon',
    'LightbulbIcon',
    'LinkIcon',
    'BellIcon',
    'BookmarkIcon',
    'FlagIcon',
    'GlobeEarthIcon',
    'HashmarkIcon',
    'LettersIcon',
    'MagicWandIcon',
    'MusicIcon',
    'PencilIcon',
    'PinIcon',
    'ShieldIcon',
    'TagIcon',
    'ReactionIcon',
]
