import { getModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { insteadJSX } from '@veylcord/react/jsx-runtime'
import { createContext } from 'react'
import ButtonRow from './ButtonRow'
import type { FC } from 'react'

interface ButtonsProps {
    channel: { id: string }
}

interface ChatInputProps {
    /** Only set on the page that creates a thread. */
    threadCreationCallback?: unknown
}

const ChatInputPath = 'modules/chat_input/native/ChatInput.tsx'
const ButtonsPath =
    'modules/chat_input/native/action_buttons/ChatInputActions.tsx'

export default plugin({
    start({ cleanup }) {
        /** A thread that doesn't exist yet has no first message. */
        const IsNewThread = createContext(false)

        cleanup(
            getModuleWithImportedPath<{ default: FC<ChatInputProps> }>(
                ChatInputPath,
                ({ default: ChatInput }) => {
                    cleanup(
                        insteadJSX(ChatInput, ([type, props, key], jsx) => {
                            if (!props.threadCreationCallback)
                                return jsx(type, props, key)

                            const children = jsx(type, props)
                            return jsx(
                                IsNewThread.Provider,
                                { value: true, children },
                                key,
                            )
                        }),
                    )
                },
            ),
            getModuleWithImportedPath<{ default: FC<ButtonsProps> }>(
                ButtonsPath,
                ({ default: Buttons }) => {
                    cleanup(
                        insteadJSX(Buttons, ([type, props, key], jsx) =>
                            jsx(
                                ButtonRow,
                                {
                                    channelId: props.channel.id,
                                    discordButtons: jsx(type, props),
                                    IsNewThread,
                                },
                                key,
                            ),
                        ),
                    )
                },
            ),
        )
    },
})
