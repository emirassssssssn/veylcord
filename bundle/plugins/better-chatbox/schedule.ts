import { lookupModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { lookupModule } from '@veylcord/modules/finders'
import { withProps } from '@veylcord/modules/finders/filters'
import { getModuleDependencies } from '@veylcord/modules/metro/utils'
import type { Channel } from './discord'

interface Permissions {
    canSendScheduledMessagesInChannel(
        channel: Channel,
        location: string,
    ): boolean
}

interface Sheets {
    openScheduleMessageActionSheet(channelId: string, entryPoint: unknown): void
}

interface EntryPoints {
    ScheduledMessageEntryPoint: { ATTACH_MENU: unknown }
}

const ActionsPath = 'modules/chat_input/native/action_buttons/ChatInputActions.tsx'

/** Not everyone has scheduled messages. */
export function canSchedule(channel: Channel) {
    const [permissions] = lookupModule(
        withProps<Permissions>('canSendScheduledMessagesInChannel'),
    )
    return (
        permissions?.canSendScheduledMessagesInChannel(
            channel,
            'ChatInputActions',
        ) ?? false
    )
}

/** Discord only loads the page for it on the first use, as its own menu does here. */
function findSheets(): Sheets | undefined {
    const filter = withProps<Sheets>('openScheduleMessageActionSheet')
    const [loaded] = lookupModule(filter)
    if (loaded) return loaded

    const [, id] = lookupModuleWithImportedPath(ActionsPath)
    if (id === undefined) return
    for (const dependency of getModuleDependencies(id) ?? []) {
        const exports = __r(dependency)
        if (exports?.openScheduleMessageActionSheet) return exports
    }
}

export function openSchedule(channelId: string) {
    const [entryPoints] = lookupModule(
        withProps<EntryPoints>('ScheduledMessageEntryPoint'),
    )
    findSheets()?.openScheduleMessageActionSheet(
        channelId,
        entryPoints?.ScheduledMessageEntryPoint.ATTACH_MENU,
    )
}
