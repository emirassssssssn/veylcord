import { useRef } from 'react'
import { Animated, View } from 'react-native'
import { useStyles } from './styles'

const MinSize = 36

/** The space above and below it. */
const Margin = 4

/** Easier to hold than the bar itself, which is thin. */
const TouchWidth = 24

/**
 * Shows which part of the file is on the screen, like on computers.
 *
 * The user can also move it, as a long file has a long way to its end.
 */
export default function Scrollbar({
    offset,
    height,
    contentHeight,
    getOffset,
    onScroll,
}: {
    /** The same as `getOffset`, but the bar can follow it. */
    offset: Animated.Value
    height: number
    contentHeight: number
    getOffset(): number
    onScroll(offset: number): void
}) {
    const styles = useStyles()
    const start = useRef({ finger: 0, offset: 0 })

    const room = height - Margin * 2
    const size = Math.min(
        room,
        Math.max(MinSize, (room * height) / Math.max(height, contentHeight)),
    )
    const way = room - size
    const distance = Math.max(1, contentHeight - height)
    const canMove = () => way > 0

    return (
        <View pointerEvents="box-none" style={styles.scrollbarArea}>
            <Animated.View
                onMoveShouldSetResponder={canMove}
                onResponderGrant={({ nativeEvent: { pageY } }) => {
                    start.current = { finger: pageY, offset: getOffset() }
                }}
                onResponderMove={({ nativeEvent: { pageY } }) => {
                    const moved = (pageY - start.current.finger) / way
                    const next = start.current.offset + moved * distance
                    onScroll(Math.min(distance, Math.max(0, next)))
                }}
                onResponderTerminationRequest={() => false}
                onStartShouldSetResponder={canMove}
                style={{
                    width: TouchWidth,
                    height: size,
                    transform: [
                        {
                            translateY: offset.interpolate({
                                inputRange: [0, distance],
                                outputRange: [Margin, Margin + way],
                                extrapolate: 'clamp',
                            }),
                        },
                    ],
                }}
            >
                <View style={styles.scrollbar} />
            </Animated.View>
        </View>
    )
}
