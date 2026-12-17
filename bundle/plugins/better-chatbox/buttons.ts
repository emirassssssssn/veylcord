import { QuickActions } from './actions'
import {
    DefaultLayout,
    DiscordButtons,
    findSide,
    isDefaultLayout,
    settle,
} from './layout'
import type { Layout, Present } from './layout'
import type { Settings } from './settings'

/** What the settings show about a button. */
export interface ButtonInfo {
    id: string
    label: string
    description: string
    icon: string
    kind: 'discord' | 'quick' | 'text' | 'plugin'
}

const DiscordInfos: Record<
    (typeof DiscordButtons)[number],
    Omit<ButtonInfo, 'id' | 'kind'>
> = {
    plus: {
        label: 'Menu',
        description: 'Photos, polls, threads, and more',
        icon: 'PlusLargeIcon',
    },
    gift: {
        label: 'Gift',
        description: 'Only in chats where Discord offers it',
        icon: 'GiftIcon',
    },
    emoji: {
        label: 'Emoji',
        description: 'Emoji, GIFs, and stickers',
        icon: 'ReactionIcon',
    },
}

/** Every button that could be in the bar. */
export const getAllButtons = (settings: Settings): ButtonInfo[] => [
    ...DiscordButtons.map(id => ({
        ...DiscordInfos[id],
        id,
        kind: 'discord' as const,
    })),
    ...Object.entries(settings.seen).map(([id, { label }]) => ({
        id,
        label,
        description: 'From another plugin',
        icon: 'PuzzlePieceIcon',
        kind: 'plugin' as const,
    })),
    ...settings.textButtons.map(({ id, name, text, icon }) => ({
        id,
        label: name,
        description: text,
        icon,
        kind: 'text' as const,
    })),
    ...QuickActions.map(({ id, label, description, icon }) => ({
        id,
        label,
        description,
        icon,
        kind: 'quick' as const,
    })),
]

/** The layout with a place for every button that shows up by itself. */
export function getFullLayout({ layout, seen }: Settings): Layout {
    const present: Present[] = Object.entries(seen).map(([id, { side }]) => ({
        id,
        home: side,
    }))
    return settle(layout ?? DefaultLayout, present)
}

/** Buttons of one side, without those that are gone, such as a deleted text button. */
export function getSideButtons(
    settings: Settings,
    side: 'left' | 'right',
): ButtonInfo[] {
    const infos = new Map(getAllButtons(settings).map(info => [info.id, info]))
    return getFullLayout(settings)[side].flatMap(id => infos.get(id) ?? [])
}

export function getUnusedButtons(settings: Settings): ButtonInfo[] {
    const layout = getFullLayout(settings)
    return getAllButtons(settings).filter(({ id }) => !findSide(layout, id))
}

export const changeLayout = (
    settings: Settings,
    change: (layout: Layout) => Layout,
): Settings => {
    const layout = change(getFullLayout(settings))
    return { ...settings, layout: isDefaultLayout(layout) ? null : layout }
}
