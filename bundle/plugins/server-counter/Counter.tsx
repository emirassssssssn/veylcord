import { Design } from '@veylcord/discord/design'
import { View } from 'react-native'
import { useServerCount } from './servers'
import type { PluginApi } from '@veylcord/plugins/types'
import type { ReactNode } from 'react'
import type { Storage } from '.'

/** The line is only 1 pixel high, so the text also takes some of its margin. */
const TextPlace = {
    position: 'absolute',
    top: -4,
    bottom: -4,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
} as const

/**
 * Takes the place of the line above the servers. The line stays invisible, as
 * the list has a fixed size for it.
 */
export default function Counter({
    line,
    jsonStorage,
}: {
    line: ReactNode
    jsonStorage: PluginApi<{ jsonStorage: Storage }>['jsonStorage']
}) {
    const { withWord = true } = jsonStorage.use() ?? {}
    const count = useServerCount()
    if (!count) return line

    const word = count === 1 ? 'server' : 'servers'

    return (
        <View style={{ alignSelf: 'flex-start' }}>
            <View style={{ opacity: 0 }}>{line}</View>
            <View pointerEvents="none" style={TextPlace}>
                <Design.Text
                    accessibilityLabel={`${count} ${word}`}
                    allowFontScaling={false}
                    color="text-muted"
                    lineClamp={1}
                    variant="text-xxs/semibold"
                >
                    {withWord ? `${count} ${word}` : `${count}`}
                </Design.Text>
            </View>
        </View>
    )
}
