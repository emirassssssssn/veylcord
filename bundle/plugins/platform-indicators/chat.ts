import { getModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { instead } from '@veylcord/patcher'
import { getColorValue } from './colors'
import {
    describeDevices,
    getDevices,
    getMainDevice,
    isCurrentUser,
} from './devices'
import { getPicture } from './pictures'
import { Defaults } from './settings'
import type { PluginApi } from '@veylcord/plugins/types'
import type { Storage } from './settings'

interface MessageOptions {
    message: { author?: { id: string; bot?: boolean } }
    /** The first message of a group, which has the name. */
    isFirst?: boolean
    isInlineReplyPreview?: boolean
    renderContentOnly?: boolean
}

/** The icon of a role, as Discord gives it to Android. */
interface RoleIcon {
    alt: string
    name: string
    size: number
    /** The address of a picture. */
    source: string
}

interface MessageContent {
    roleIcon?: RoleIcon | null
}

/** Discord's size for the icons of roles. */
const RoleIconSize = 18

/**
 * Android draws messages, so there's no component to put icons in. The icon of
 * a role is the only picture after a name that it knows.
 */
export function addChatIcons({
    cleanup,
    jsonStorage,
}: PluginApi<{ jsonStorage: Storage }>) {
    cleanup(
        getModuleWithImportedPath<{
            default(options: MessageOptions): MessageContent
        }>(
            'modules/messages/native/renderer/createMessageContent.tsx',
            exports =>
                cleanup(
                    instead(exports, 'default', ([options], createContent) => {
                        const content = createContent(options)
                        const settings = { ...Defaults, ...jsonStorage.cache }
                        if (!settings.chat || content.roleIcon) return content

                        const icon = getIcon(options, settings)
                        if (icon) content.roleIcon = icon
                        return content
                    }),
                ),
        ),
    )
}

function getIcon(
    {
        message,
        isFirst,
        isInlineReplyPreview,
        renderContentOnly,
    }: MessageOptions,
    { own, withColors }: Storage,
): RoleIcon | undefined {
    if (!isFirst || isInlineReplyPreview || renderContentOnly) return

    const { author } = message
    if (!author || author.bot || (!own && isCurrentUser(author.id))) return

    const devices = getDevices(author.id)
    const main = getMainDevice(devices)
    if (!main) return

    const color = getColorValue(withColors ? main.status : 'plain')
    if (color === undefined) return

    const text = describeDevices(devices)
    return {
        alt: text,
        // Discord shows the name in a message when the icon is tapped
        name: text,
        size: RoleIconSize,
        source: getPicture(main.platform, color),
    }
}
