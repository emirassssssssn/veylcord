import { getModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { insteadJSX } from '@veylcord/react/jsx-runtime'
import Counter from './Counter'
import Settings from './Settings'
import type { FC } from 'react'
import type { CounterProps } from './Counter'
import type { CounterStyle } from './text'

export interface Storage {
    style: CounterStyle
}

const CounterPath =
    'modules/chat_input/native/accessories/ChatInputCharCounter.tsx'
const LimitPath = 'modules/messages/useMessageMaxLength.tsx'

export default plugin<{ jsonStorage: Storage }>({
    jsonStorage: { load: true, default: { style: 'limit' } },
    start({ cleanup, jsonStorage }) {
        let limits: { getMaxMessageLength?(): number } | undefined
        // More with Nitro, so this asks Discord every time
        const getLimit = () => limits?.getMaxMessageLength?.()

        cleanup(
            getModuleWithImportedPath<typeof limits>(LimitPath, exports => {
                limits = exports
            }),
            getModuleWithImportedPath<{ default: FC<CounterProps> }>(
                CounterPath,
                ({ default: DiscordCounter }) => {
                    cleanup(
                        insteadJSX(DiscordCounter, ([, props, key], jsx) =>
                            jsx(
                                Counter,
                                {
                                    DiscordCounter,
                                    counterProps: props,
                                    getLimit,
                                    jsonStorage,
                                },
                                key,
                            ),
                        ),
                    )
                },
            ),
        )
    },
    SettingsComponent: Settings,
})
