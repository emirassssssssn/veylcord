import { withProps } from '@veylcord/modules/finders/filters'
import { lazyModule } from '@veylcord/utils/modules/lazy'
import { replaceWords } from './replace'
import Settings from './Settings'
import type { Rule } from './replace'

export interface Storage {
    rules: Rule[]
}

interface MessageActionCreators {
    sendMessage(
        channelId: string,
        message: { content?: string },
        ...rest: unknown[]
    ): Promise<unknown>
    editMessage(): Promise<unknown>
}

export default plugin<{ jsonStorage: Storage }>({
    jsonStorage: {
        load: true,
        default: { rules: [{ from: 'brb', to: 'be right back' }] },
    },
    start({ cleanup, jsonStorage }) {
        cleanup(
            lazyModule(
                withProps<MessageActionCreators>('sendMessage', 'editMessage'),
            ).before('sendMessage', ([channelId, message, ...rest]) => {
                const rules = jsonStorage.cache?.rules ?? []
                const content =
                    message.content && replaceWords(message.content, rules)

                return [channelId, { ...message, content }, ...rest]
            }),
        )
    },
    SettingsComponent: Settings,
})
