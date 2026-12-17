import {
    ActionSheetActionCreators,
    AlertActionCreators,
} from '@veylcord/discord/actions'
import { Tokens } from '@veylcord/discord/common/tokens'
import { Design } from '@veylcord/discord/design'
import {
    startTransition,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'
import { Keyboard, Pressable, ScrollView, View } from 'react-native'
import { getGuard } from './guard'
import type { ComponentType, ReactNode } from 'react'
import type { ViewStyle } from 'react-native'

/** Small pieces that all pages use. */

export const RowStyle: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
}

/// SHEETS AND ALERTS

const KeyPrefix = 'BETTER_THEMES_'

export function openSheet<T extends object>(
    key: string,
    Sheet: ComponentType<T>,
    props: T,
) {
    const Guard = getGuard()
    const GuardedSheet = (props: T) => (
        <Guard onBack={() => closeSheet(key)}>
            <Sheet {...props} />
        </Guard>
    )
    ActionSheetActionCreators.openLazy(
        Promise.resolve({ default: GuardedSheet as ComponentType<any> }),
        KeyPrefix + key,
        props,
    )
}

export const closeSheet = (key: string) =>
    ActionSheetActionCreators.hideActionSheet(KeyPrefix + key)

export const Sheet = ({
    children,
    subtitle,
    title,
}: {
    children: ReactNode
    subtitle?: string
    title: string
}) => (
    <Design.ActionSheet
        header={
            <Design.BottomSheetTitleHeader subtitle={subtitle} title={title} />
        }
        keyboardShouldPersistTaps="handled"
        scrollable
    >
        <Design.Stack spacing={16} style={{ paddingVertical: 16 }}>
            {children}
        </Design.Stack>
    </Design.ActionSheet>
)

export function confirm({
    action,
    content,
    isDangerous,
    onConfirm,
    title,
}: {
    action: string
    content: string
    isDangerous?: boolean
    onConfirm(): void
    title: string
}) {
    AlertActionCreators.openAlert(
        `${KeyPrefix}CONFIRM`,
        <Design.AlertModal
            actions={
                <>
                    <Design.AlertActionButton
                        onPress={onConfirm}
                        text={action}
                        variant={isDangerous ? 'destructive' : 'primary'}
                    />
                    <Design.AlertActionButton
                        text="Cancel"
                        variant="secondary"
                    />
                </>
            }
            content={content}
            title={title}
        />,
    )
}

/// SMALL PARTS

export const Hint = ({ children }: { children: string }) => (
    <Design.Text color="text-muted" variant="text-sm/medium">
        {children}
    </Design.Text>
)

export const Swatch = ({
    color,
    size = 24,
}: {
    color?: string
    size?: number
}) => (
    <View
        style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: 1,
            borderColor: '#80848e80',
            backgroundColor: color ?? 'transparent',
        }}
    />
)

/** Something that the user should know, with what they can do about it. */
export const Notice = ({
    actions,
    text,
    title,
}: {
    actions: { text: string; onPress(): void }[]
    text: string
    title: string
}) => (
    <Design.TableRowGroup description={text} title={title}>
        {actions.map(action => (
            <Design.TableRow
                arrow
                key={action.text}
                label={action.text}
                onPress={action.onPress}
            />
        ))}
    </Design.TableRowGroup>
)

const createChipStyles = () => {
    const { colors, radii } = Tokens.default
    return Design.createStyles({
        chip: {
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: radii.round,
            backgroundColor: colors.CONTROL_SECONDARY_BACKGROUND_DEFAULT,
        },
        chosen: { backgroundColor: colors.CONTROL_PRIMARY_BACKGROUND_DEFAULT },
        text: { color: colors.CONTROL_SECONDARY_TEXT_DEFAULT },
        chosenText: { color: colors.CONTROL_PRIMARY_TEXT_DEFAULT },
    })
}
let useChipStyles: ReturnType<typeof createChipStyles> | undefined

/**
 * Buttons in one line that can be moved sideways.
 *
 * There are up to twenty on a page, and Discord's own buttons would take longer than the list below.
 *
 * @param props `onPress` has to be the same function each time.
 */
export function Chips({
    chosen,
    names,
    onPress,
}: {
    chosen?: string
    names: readonly string[]
    onPress(name: string): void
}) {
    useChipStyles ??= createChipStyles()
    const styles = useChipStyles()

    return useMemo(
        () => (
            <View>
                <ScrollView
                    contentContainerStyle={{ gap: 8 }}
                    horizontal
                    keyboardShouldPersistTaps="handled"
                    showsHorizontalScrollIndicator={false}
                >
                    {names.map(name => (
                        <Pressable
                            accessibilityLabel={name}
                            accessibilityRole="button"
                            accessibilityState={{ selected: name === chosen }}
                            key={name}
                            onPress={() => onPress(name)}
                            style={[
                                styles.chip,
                                name === chosen && styles.chosen,
                            ]}
                        >
                            <Design.Text
                                style={
                                    name === chosen
                                        ? styles.chosenText
                                        : styles.text
                                }
                                variant="text-sm/semibold"
                            >
                                {name}
                            </Design.Text>
                        </Pressable>
                    ))}
                </ScrollView>
            </View>
        ),
        [chosen, names, onPress, styles],
    )
}

/** @param props `colors` and `onPress` have to be the same each time. */
export const SwatchButtons = ({
    colors,
    onPress,
}: {
    colors: readonly { color: string; name: string }[]
    onPress(name: string): void
}) =>
    useMemo(
        () => (
            <View>
                <ScrollView
                    contentContainerStyle={{ gap: 12 }}
                    horizontal
                    keyboardShouldPersistTaps="handled"
                    showsHorizontalScrollIndicator={false}
                >
                    {colors.map(({ color, name }) => (
                        <Pressable
                            accessibilityLabel={name}
                            accessibilityRole="button"
                            key={name}
                            onPress={() => onPress(name)}
                        >
                            <Swatch color={color} size={36} />
                        </Pressable>
                    ))}
                </ScrollView>
            </View>
        ),
        [colors, onPress],
    )

/** The slider would jump if it got its own value back while it moves. */
function useSliderValue(value: number) {
    const [start, setStart] = useState(value)
    const latest = useRef(value)

    useEffect(() => {
        if (value === latest.current) return
        latest.current = value
        setStart(value)
    }, [value])

    return [start, latest] as const
}

export function NumberSlider({
    label,
    max,
    min,
    onChange,
    step = 1,
    text,
    value,
}: {
    label: string
    max: number
    min: number
    onChange(value: number): void
    step?: number
    text: string
    value: number
}) {
    const [start, latest] = useSliderValue(value)
    return (
        <View>
            <View style={[RowStyle, { justifyContent: 'space-between' }]}>
                <Design.Text color="text-default" variant="text-md/medium">
                    {label}
                </Design.Text>
                <Design.Text color="text-muted" variant="text-sm/medium">
                    {text}
                </Design.Text>
            </View>
            <View style={{ height: 40 }}>
                <Design.Slider
                    maximumValue={max}
                    minimumValue={min}
                    onValueChange={next => {
                        if (next === latest.current) return
                        latest.current = next
                        // A finger is faster than the drawing, which then skips steps
                        startTransition(() => onChange(next))
                    }}
                    step={step}
                    value={Math.min(max, Math.max(min, start))}
                />
            </View>
        </View>
    )
}

/**
 * How much of a view the keyboard covers.
 *
 * Nothing on phones where the whole window gets smaller.
 */
export function useKeyboardOverlap() {
    const view = useRef<View>(null)
    const [overlap, setOverlap] = useState(0)

    useEffect(() => {
        const shown = Keyboard.addListener('keyboardDidShow', event => {
            const top = event.endCoordinates.screenY
            view.current?.measureInWindow((_x, y, _width, height) =>
                setOverlap(Math.max(0, y + height - top)),
            )
        })
        const hidden = Keyboard.addListener('keyboardDidHide', () =>
            setOverlap(0),
        )
        return () => {
            shown.remove()
            hidden.remove()
        }
    }, [])

    return [view, overlap] as const
}
