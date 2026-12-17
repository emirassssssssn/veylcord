import {
    createElement,
    memo,
    useContext,
    useEffect,
    useImperativeHandle,
    useLayoutEffect,
    useRef,
    useState,
} from 'react'
import { parts } from './discord'
import { getPluginButtonId } from './settings'
import type { ReactElement } from 'react'
import type {
    ActionsProps,
    ButtonProps,
    Piece,
    Place,
    RightActionsProps,
    SendButtonProps,
    SideHandle,
} from './discord'

/**
 * Each component here takes the place of one of Discord's.
 *
 * All of them create Discord's component with `createElement`. JSX would bring back this one, forever.
 */

/** Gives the bar something to draw. The bar doesn't make this render again, so it can't loop. */
function usePublish(place: Place | null, pieces: Piece[] | null) {
    const key = useRef({}).current
    const publish = place?.publish

    useLayoutEffect(() => {
        if (pieces) publish?.(key, pieces)
    })
    useLayoutEffect(() => () => publish?.(key, null), [key, publish])
}

/** Buttons in here belong to Discord's component, and aren't from another plugin. */
const Plain = ({ children }: { children: ReactElement }) => (
    <parts.Place.Provider value={null}>{children}</parts.Place.Provider>
)

/** The "+" button. */
export function createActionsPiece() {
    return memo(function BetterChatboxActions(props: ActionsProps) {
        const place = useContext(parts.Place)
        const element = createElement(parts.Actions!, props)

        usePublish(
            place,
            place?.publish
                ? [{ id: 'plus', home: 'left', element, actions: props }]
                : null,
        )

        return place?.publish ? null : <Plain>{element}</Plain>
    })
}

/** The gift and the emoji button. */
export function createRightActionsPiece() {
    return memo(function BetterChatboxRightActions(props: RightActionsProps) {
        const { ref, ...others } = props
        const place = useContext(parts.Place)
        const settings = useContext(parts.Settings)
        const keepsGift = settings?.keepsGift ?? false

        const main = useRef<SideHandle>(null)
        const gift = useRef<SideHandle>(null)

        useImperativeHandle(
            ref,
            () => ({
                // Keeps what a later version of Discord may add
                ...main.current,
                onDismissActions(isFocused) {
                    place?.setTyping(true)
                    if (keepsGift) return
                    main.current?.onDismissActions(isFocused)
                    gift.current?.onDismissActions(isFocused)
                },
                onShowActions(isFocused) {
                    place?.setTyping(false)
                    main.current?.onShowActions(isFocused)
                    gift.current?.onShowActions(isFocused)
                },
            }),
            [place, keepsGift],
        )

        if (settings?.isSuggestionHidden) others.suggestedExpressions = null

        const pieces: Piece[] = []
        if (place?.publish) {
            // Discord has both in one component, so each copy shows one of them
            pieces.push({
                id: 'emoji',
                home: 'right',
                element: createElement(parts.RightActions!, {
                    ...others,
                    shouldShowGiftButton: false,
                    ref: main,
                }),
                rightActions: props,
            })
            if (others.shouldShowGiftButton)
                pieces.push({
                    id: 'gift',
                    home: 'right',
                    element: (
                        <parts.GiftOnly.Provider value={true}>
                            {createElement(parts.RightActions!, {
                                ...others,
                                suggestedExpressions: null,
                                ref: gift,
                            })}
                        </parts.GiftOnly.Provider>
                    ),
                })
        }
        usePublish(place, place?.publish ? pieces : null)

        if (place?.publish) return null
        return (
            <Plain>
                {createElement(parts.RightActions!, { ...others, ref: main })}
            </Plain>
        )
    })
}

/** The emoji button, or the emoji of Discord's suggestion. */
export function createEmojiPiece() {
    return memo(function BetterChatboxEmoji(props: { style?: any }) {
        const { button } = useContext(parts.Look)
        if (useContext(parts.GiftOnly)) return null
        return createElement(
            parts.EmojiButton!,
            button ? { ...props, style: [props.style, button] } : props,
        )
    })
}

/** The send button, which is the microphone while there is no text. */
export function createSendPiece() {
    return memo(function BetterChatboxSend(props: SendButtonProps) {
        const settings = useContext(parts.Settings)
        const { send } = useContext(parts.Look)

        const element = createElement(parts.SendButton!, {
            ...props,
            canSendVoiceMessage:
                props.canSendVoiceMessage && !settings?.isVoiceHidden,
        })

        return (
            <Plain>
                <parts.Look.Provider value={send ? { button: send } : {}}>
                    {element}
                </parts.Look.Provider>
            </Plain>
        )
    })
}

/**
 * Any round button of the chat bar.
 *
 * Discord's own ones are always in one of the components above.
 * So if the bar can see a button, another plugin made it.
 */
export function createButtonPiece() {
    return memo(function BetterChatboxButton(props: ButtonProps) {
        const place = useContext(parts.Place)
        const { button } = useContext(parts.Look)
        const { accessibilityLabel } = props

        // Stays the same when the button changes its label
        const [id] = useState(() => getPluginButtonId(accessibilityLabel))
        useEffect(() => {
            place?.remember(id, accessibilityLabel ?? 'Button', place.side)
            // Once is enough
        }, [])

        const element = createElement(
            parts.Button!,
            button ? { ...props, style: [props.style, button] } : props,
        )

        usePublish(
            place,
            place?.publish ? [{ id, home: place.side, element }] : null,
        )

        return place?.publish ? null : element
    })
}
