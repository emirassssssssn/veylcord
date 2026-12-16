import { withProps } from '@veylcord/modules/finders/filters'
import { registerInternalPlugin } from '@veylcord/plugins/_'
import { lazyModule } from '@veylcord/utils/modules/lazy'
import { cleanLinks } from './links'
import manifest from './manifest.json'

interface MessageContent {
    content?: string
}

registerInternalPlugin(manifest, {
    start({ cleanup }) {
        // actions/MessageActionCreators.tsx
        const MessageActionCreators = lazyModule(
            withProps<{
                sendMessage(
                    channelId: string,
                    message: MessageContent,
                    ...rest: unknown[]
                ): Promise<unknown>
                editMessage(
                    channelId: string,
                    messageId: string,
                    message: MessageContent,
                ): Promise<unknown>
            }>('sendMessage', 'editMessage'),
        )

        cleanup(
            MessageActionCreators.before(
                'sendMessage',
                ([channelId, message, ...rest]) => [
                    channelId,
                    cleanMessage(message),
                    ...rest,
                ],
            ),
            MessageActionCreators.before(
                'editMessage',
                ([channelId, messageId, message]) => [
                    channelId,
                    messageId,
                    cleanMessage(message),
                ],
            ),
        )
    },
})

function cleanMessage(message: MessageContent): MessageContent {
    return message?.content
        ? { ...message, content: cleanLinks(message.content) }
        : message
}
