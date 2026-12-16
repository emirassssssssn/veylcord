import VeylcordIcon from '~assets/VeylcordIcon'
// TODO: switch to external fetches
import Data from './data.json'
import type { ImageSourcePropType } from 'react-native'

// TODO: possibly fetch from external source?
export const Badges = {
    veylcord_team: {
        label: 'Veylcord Team',
        description: 'This user is a Veylcord team member.',
        icon: VeylcordIcon,
        bnw: true,
        showDialog: true,
    },
} satisfies Record<string, Badge>

export const UsersWithBadges = Data as Record<string, BadgeId[]>

export type Badge = {
    label: string
    icon: ImageSourcePropType
    description: string
    /**
     * Black and white icon
     * @default false
     */
    bnw?: boolean
    showDialog?: boolean
}

export type BadgeId = keyof typeof Badges
