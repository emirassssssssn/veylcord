import { lookupModule } from '@veylcord/modules/finders'
import { withProps } from '@veylcord/modules/finders/filters'
import { useMemo } from 'react'
import type { ComponentType, ReactElement } from 'react'

interface Tap {
    maxDuration(time: number): Tap
    runOnJS(value: boolean): Tap
    onBegin(
        listener: (event: { absoluteX: number; absoluteY: number }) => void,
    ): Tap
}

interface Gestures {
    Gesture: { Tap(): Tap }
    GestureDetector: ComponentType<{ gesture: Tap; children: ReactElement }>
}

/** In milliseconds, between the touch and what Discord tells about it. */
const MaxAge = 3000

let gestures: Gestures | undefined

const getGestures = () =>
    (gestures ??= lookupModule(
        withProps<Gestures>('Gesture', 'GestureDetector'),
    )[0])

let last = { x: 0, y: 0, time: 0 }

/** The last touch in a chat, if it was just now. */
export const getLastTouch = () =>
    Date.now() - last.time < MaxAge ? last : undefined

/**
 * Remembers where the user touches what is inside.
 *
 * It ends right after the start of each touch, so it doesn't change what
 * happens with them.
 */
export function TouchArea({ children }: { children: ReactElement }) {
    const { Gesture, GestureDetector } = getGestures()!
    const gesture = useMemo(
        () =>
            Gesture.Tap()
                .maxDuration(1)
                .runOnJS(true)
                .onBegin(({ absoluteX: x, absoluteY: y }) => {
                    last = { x, y, time: Date.now() }
                }),
        [],
    )
    return <GestureDetector gesture={gesture}>{children}</GestureDetector>
}

export const canTrackTouches = () => !!getGestures()
