import { Tokens } from '@veylcord/discord/common/tokens'
import { Design } from '@veylcord/discord/design'
import {
    createElement,
    useCallback,
    useContext,
    useLayoutEffect,
    useMemo,
    useState,
} from 'react'
import { View } from 'react-native'
import { getTextAction, QuickActions } from './actions'
import { parts } from './discord'
import { getIconComponent } from './icons'
import { arrange, findSide } from './layout'
import {
    changeElement,
    changeTextBox,
    findElement,
    isTextBox,
    readRow,
    withChildren,
    withRow,
} from './tree'
import type { ReactElement, ReactNode } from 'react'
import type { LayoutChangeEvent, ViewStyle } from 'react-native'
import type { ActionContext } from './actions'
import type { ContainerProps, Piece, Place } from './discord'
import type { Present, Side } from './layout'
import type { Settings } from './settings'

/** Keeps something in the tree without giving it any room. */
const OutOfTheWay: ViewStyle = { position: 'absolute', left: 0, bottom: 0 }

/** Discord still points to its own button, for example with a hint. */
const Parked: ViewStyle = { ...OutOfTheWay, opacity: 0 }

const createBarStyles = () =>
    Design.createStyles({
        row: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: Tokens.default.modules.mobile.CHAT_INPUT_ACTION_BUTTON_GAP,
        },
    })

let useBarStyles: ReturnType<typeof createBarStyles> | undefined

/** Draws the part of the bar that has the text box and the buttons. */
export function createBar() {
    return function BetterChatboxBar(props: ContainerProps) {
        const settings = useContext(parts.Settings)
        return settings ? (
            <Bar container={props} settings={settings} />
        ) : (
            createElement(parts.Container!, props)
        )
    }
}

type Pieces = ReadonlyMap<object, Piece[]>

function Bar({
    container,
    settings,
}: {
    container: ContainerProps
    settings: Settings
}) {
    const [pieces, setPieces] = useState<Pieces>(() => new Map())
    const [isTyping, setTyping] = useState(false)
    const isCustom = settings.layout !== null

    const publish = useCallback((key: object, list: Piece[] | null) => {
        setPieces(old => {
            if (!list && !old.has(key)) return old
            const next = new Map(old)
            if (list) next.set(key, list)
            else next.delete(key)
            return next
        })
    }, [])

    // Discord loads its button when it draws the first one
    const [, setLoaded] = useState(parts.Button !== undefined)
    useLayoutEffect(() => parts.whenButtonLoads(() => setLoaded(true)), [])

    const places = useMemo(() => {
        const create = (side: Side): Place => ({
            side,
            publish: isCustom ? publish : undefined,
            setTyping,
            remember: parts.remember,
        })
        return { left: create('left'), right: create('right') }
    }, [isCustom, publish])

    const { children } = container
    const textBox = findElement(
        children,
        props => props.chatInputRef !== undefined,
    )?.props.chatInputRef

    const drawn = isCustom
        ? getDrawn(settings, [...pieces.values()].flat(), isTyping, textBox)
        : undefined

    const changed = changeElement(children, element => {
        const row = readRow(element)
        if (!row) return

        const { left, textBox, right, send } = row
        const createSide = (side: Side, cell: ReactElement<any>) => (
            <BarSide
                buttons={drawn?.[side]}
                cell={cell}
                parked={side === 'left' ? drawn?.parked : undefined}
                place={places[side]}
            />
        )

        return withRow(element, {
            left: createSide('left', left),
            textBox: withChildren(
                textBox,
                <TextColors>
                    {changeTextBox(textBox, getTextBoxProps(settings, textBox))
                        .props.children}
                </TextColors>,
                // Discord moves the text closer to the button that is gone
                drawn && !drawn.left.length
                    ? { style: [textBox.props.style, { marginLeft: 0 }] }
                    : undefined,
            ),
            right: createSide('right', right),
            send: (
                <parts.Place.Provider value={places.right}>
                    {send}
                </parts.Place.Provider>
            ),
        })
    })

    return createElement(
        parts.Container!,
        container,
        // Another version of Discord could look different. It keeps its own bar then
        changed ?? children,
    )
}

/** One side of the text box. Without `buttons`, it stays as Discord made it. */
function BarSide({
    buttons,
    cell,
    parked,
    place,
}: {
    buttons?: ReactElement[]
    /** Discord's view around its own buttons of this side. */
    cell: ReactElement<any>
    parked?: ReactElement
    place: Place
}) {
    // Something of another plugin that isn't one of Discord's buttons
    const [hasMore, setMore] = useState(false)
    useBarStyles ??= createBarStyles()
    const { row } = useBarStyles()

    const own = (
        <parts.Place.Provider value={place}>
            {cell.props.children}
        </parts.Place.Provider>
    )
    if (!buttons) return withChildren(cell, own)

    const onLayout = ({ nativeEvent }: LayoutChangeEvent) =>
        setMore(nativeEvent.layout.width > 1)

    const content = [
        ...buttons,
        <View
            key="more"
            onLayout={onLayout}
            style={hasMore ? undefined : OutOfTheWay}
        >
            {own}
        </View>,
        parked && (
            <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                key="parked"
                pointerEvents="none"
                style={Parked}
            >
                {parked}
            </View>
        ),
    ]

    return withChildren(cell, <View style={row}>{content}</View>, {
        // An empty side would still leave a gap
        style:
            buttons.length || hasMore
                ? cell.props.style
                : [cell.props.style, OutOfTheWay],
    })
}

/** Text and placeholder share their colors with other parts of the bar, so this is only for them. */
function TextColors({ children }: { children: ReactNode }) {
    const settings = useContext(parts.Settings)
    const marker = useMemo(
        () => settings && parts.engine?.getMarkers(settings).text,
        [settings],
    )
    return <WithMarker marker={marker ?? undefined}>{children}</WithMarker>
}

/** Turns on sizes and colors of the look engine for everything inside. */
export function WithMarker({
    children,
    marker,
}: {
    children: ReactNode
    marker?: string
}) {
    const { ThemeContext, ThemeContextProvider: Provider } = parts
    if (!ThemeContext || !Provider) return children
    return (
        <WithExperiment
            context={ThemeContext}
            marker={marker}
            Provider={Provider}
        >
            {children}
        </WithExperiment>
    )
}

function WithExperiment({
    children,
    context,
    marker,
    Provider,
}: {
    children: ReactNode
    context: NonNullable<typeof parts.ThemeContext>
    marker?: string
    Provider: NonNullable<typeof parts.ThemeContextProvider>
}) {
    const experiments = useContext(context)?.enabledExperiments
    const enabled = useMemo(
        // First, as Discord takes the first one that has a color
        () => (marker ? [marker, ...(experiments ?? [])] : experiments),
        [experiments, marker],
    )
    return <Provider enabledExperiments={enabled}>{children}</Provider>
}

function getTextBoxProps(settings: Settings, cell: ReactElement<any>) {
    const { placeholder, sizes } = settings
    const box = findElement(cell, isTextBox)

    const changes: { placeholder?: string; maxHeight?: number } = {}
    // Discord explains there why somebody can't write
    if (placeholder && box?.props.editable !== false)
        changes.placeholder = placeholder.replaceAll(
            '{default}',
            box?.props.placeholder ?? '',
        )
    if (sizes.maxHeight !== undefined) changes.maxHeight = sizes.maxHeight

    return Object.keys(changes).length ? changes : undefined
}

interface Drawn extends Record<Side, ReactElement[]> {
    parked?: ReactElement
}

/** The buttons to draw on both sides, in the order of the user. */
function getDrawn(
    settings: Settings,
    pieces: Piece[],
    isTyping: boolean,
    textBox: ActionContext['textBox'],
): Drawn {
    const layout = settings.layout!
    const elements = new Map<string, ReactElement[]>()
    const present: Present[] = []
    const add = (id: string, home: Side, element: ReactElement) => {
        const list = elements.get(id)
        if (list) {
            list.push(element)
            return
        }
        elements.set(id, [element])
        present.push({ id, home })
    }

    for (const { id, home, element } of pieces) {
        // Discord makes room for the text as soon as there is one
        if (id === 'gift' && isTyping && !settings.keepsGift) continue
        add(id, home, element)
    }

    const actions = pieces.find(piece => piece.actions)?.actions
    const rightActions = pieces.find(piece => piece.rightActions)?.rightActions

    if (actions && parts.Button && !(isTyping && settings.hidesAdded)) {
        const context = { actions, rightActions, textBox }
        const own = [
            ...QuickActions,
            ...settings.textButtons.map(getTextAction),
        ]
        for (const action of own) {
            if (!findSide(layout, action.id) || !action.isAvailable(context))
                continue

            add(
                action.id,
                'left',
                createElement(parts.ButtonPiece, {
                    accessibilityLabel: action.label,
                    IconComponent: getIconComponent(action.icon),
                    onPress: () => action.press(context),
                }),
            )
        }
    }

    const { left, right } = arrange(layout, present)
    const draw = (ids: string[]) =>
        ids.flatMap(id =>
            elements
                .get(id)!
                .map((element, i) => <View key={`${id}/${i}`}>{element}</View>),
        )

    return {
        left: draw(left),
        right: draw(right),
        parked: layout.hidden.includes('plus')
            ? elements.get('plus')?.[0]
            : undefined,
    }
}
