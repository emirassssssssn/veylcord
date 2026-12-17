import { Design } from '@veylcord/discord/design'
import { useImperativeHandle, useRef, useState } from 'react'
import { View } from 'react-native'
import { describeLength, getColor } from './text'
import type { PluginApi } from '@veylcord/plugins/types'
import type { FC, Ref } from 'react'
import type { Storage } from '.'

/** The message box calls this after every change of the text. */
interface CounterHandle {
    onMessageLengthChanged(length: number): void
}

export interface CounterProps {
    ref?: Ref<CounterHandle>
    style?: object
}

/** The free space above the send button. */
const TextPlace = { position: 'absolute', top: 0, right: 14 } as const

const Hidden = { position: 'absolute', display: 'none' } as const

/** Takes the place of Discord's counter, which only shows up near the limit. */
export default function Counter({
    DiscordCounter,
    counterProps,
    getLimit,
    jsonStorage,
}: {
    DiscordCounter: FC<CounterProps>
    counterProps: CounterProps
    getLimit: () => number | undefined
    jsonStorage: PluginApi<{ jsonStorage: Storage }>['jsonStorage']
}) {
    const { style = 'limit' } = jsonStorage.use() ?? {}
    const [length, setLength] = useState(0)
    const discord = useRef<CounterHandle>(null)

    useImperativeHandle(
        counterProps.ref,
        () => ({
            // Keeps what a later version of Discord may add
            ...discord.current,
            onMessageLengthChanged(length) {
                discord.current?.onMessageLengthChanged(length)
                setLength(length)
            },
        }),
        [],
    )

    const limit = getLimit()

    return (
        <>
            <DiscordCounter {...counterProps} ref={discord} style={Hidden} />
            {length > 0 && (
                <View pointerEvents="none" style={TextPlace}>
                    <Design.Text
                        allowFontScaling={false}
                        color={getColor(length, limit)}
                        lineClamp={1}
                        tabularNumbers
                        variant="text-xxs/semibold"
                    >
                        {describeLength(length, limit, style)}
                    </Design.Text>
                </View>
            )}
        </>
    )
}
