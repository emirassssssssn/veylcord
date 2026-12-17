import { Tokens } from '@veylcord/discord/common/tokens'
import { Design } from '@veylcord/discord/design'
import { getModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { useContext, useLayoutEffect, useState } from 'react'
import { View } from 'react-native'
import JumpButton from './JumpButton'
import type { Context, ReactElement } from 'react'
import type { ChatInputButton } from './JumpButton'

const ButtonPath =
    'modules/chat_input/native/action_buttons/ChatInputActionButton.tsx'

/** Discord has two looks for the chat bar, with a different gap. */
const createRowStyles = () =>
    Design.createStyles({
        row: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: Tokens.default.modules.mobile.CHAT_INPUT_ACTION_BUTTON_GAP,
        },
    })

let useRowStyles: ReturnType<typeof createRowStyles> | undefined

/** Puts the button next to the ones of Discord. */
export default function ButtonRow({
    channelId,
    discordButtons,
    IsNewThread,
}: {
    channelId: string
    discordButtons: ReactElement
    IsNewThread: Context<boolean>
}) {
    const isNewThread = useContext(IsNewThread)
    const [Button, setButton] = useState<ChatInputButton>()

    useRowStyles ??= createRowStyles()
    const { row } = useRowStyles()

    // Discord loads its button when it draws the first one, just before this
    useLayoutEffect(
        () =>
            getModuleWithImportedPath<{ default: ChatInputButton }>(
                ButtonPath,
                exports => setButton(() => exports.default),
            ),
        [],
    )

    return (
        <View style={row}>
            {discordButtons}
            {Button && !isNewThread && (
                <JumpButton
                    Button={Button}
                    channelId={channelId}
                    key={channelId}
                />
            )}
        </View>
    )
}
