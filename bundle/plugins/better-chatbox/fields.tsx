import { ActionSheetActionCreators } from '@veylcord/discord/actions'
import { Design } from '@veylcord/discord/design'
import { useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { fromHsla, parseHex, toHsla } from './color'
import type { ComponentType } from 'react'
import type { ViewStyle } from 'react-native'
import type { Hsla } from './color'

export function openSheet<T extends object>(
    key: string,
    Sheet: ComponentType<T>,
    props: T,
) {
    ActionSheetActionCreators.openLazy(
        Promise.resolve({ default: Sheet as ComponentType<any> }),
        `BETTER_CHATBOX_${key}`,
        props,
    )
}

export const closeSheet = (key: string) =>
    ActionSheetActionCreators.hideActionSheet(`BETTER_CHATBOX_${key}`)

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

const Row: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 12 }

export function NumberSlider({
    label,
    max,
    min,
    onChange,
    text,
    value,
}: {
    label: string
    max: number
    min: number
    onChange(value: number): void
    text: string
    value: number
}) {
    const [start, latest] = useSliderValue(value)
    return (
        <View>
            <View style={[Row, { justifyContent: 'space-between' }]}>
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
                        onChange(next)
                    }}
                    step={1}
                    value={start}
                />
            </View>
        </View>
    )
}

/** Saving is slower than a finger, so this waits until the slider rests. */
const SaveDelay = 200

export function SizeField({
    info: { discord, label, max, min },
    onChange,
    size,
}: {
    info: { discord: number; label: string; max: number; min: number }
    /** @param size `undefined` for Discord's own. */
    onChange(size: number | undefined): void
    size: number | undefined
}) {
    const [draft, setDraft] = useState(size)
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
    const save = useRef(onChange)
    save.current = onChange

    // While the slider moves, what it saved before is already old
    useEffect(() => {
        if (timer.current === undefined) setDraft(size)
    }, [size])
    useEffect(() => () => clearTimeout(timer.current), [])

    function change(next: number) {
        setDraft(next)
        clearTimeout(timer.current)
        timer.current = setTimeout(() => {
            timer.current = undefined
            save.current(next)
        }, SaveDelay)
    }

    return (
        <View>
            <NumberSlider
                label={label}
                max={max}
                min={min}
                onChange={change}
                text={draft === undefined ? 'Discord' : `${draft}`}
                value={draft ?? discord}
            />
            {draft !== undefined && (
                <View style={{ alignSelf: 'flex-start' }}>
                    <Design.Button
                        onPress={() => {
                            clearTimeout(timer.current)
                            timer.current = undefined
                            setDraft(undefined)
                            onChange(undefined)
                        }}
                        size="sm"
                        text="Use Discord's"
                        variant="tertiary"
                    />
                </View>
            )}
        </View>
    )
}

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

const QuickColors = [
    '#5865f2',
    '#3ba55d',
    '#faa61a',
    '#ed4245',
    '#eb459e',
    '#9b59b6',
    '#1abc9c',
    '#ffffff',
    '#b5bac1',
    '#4e5058',
    '#2b2d31',
    '#000000',
]

const ColorSheetKey = 'COLOR'
const StartColor = '#5865f2'

export function openColor(
    title: string,
    color: string | undefined,
    onSave: (color: string | undefined) => void,
) {
    openSheet(ColorSheetKey, ColorSheet, { title, color, onSave })
}

function ColorSheet({
    color,
    onSave,
    title,
}: {
    color: string | undefined
    onSave(color: string | undefined): void
    title: string
}) {
    // The sliders are the source, as a hex color can't hold every position of them
    const [hsla, setHsla] = useState(() => toHsla(color ?? StartColor))
    const [text, setText] = useState(color ?? StartColor)
    const isValid = parseHex(text) !== undefined

    function move(change: Partial<Hsla>) {
        const next = { ...hsla, ...change }
        setHsla(next)
        setText(fromHsla(next))
    }

    function write(value: string) {
        setText(value)
        const hex = parseHex(value)
        if (hex) setHsla(toHsla(hex))
    }

    const slider = (
        label: string,
        key: keyof Hsla,
        max: number,
        unit: string,
    ) => (
        <NumberSlider
            label={label}
            max={max}
            min={0}
            onChange={value => move({ [key]: value })}
            text={`${hsla[key]}${unit}`}
            value={hsla[key]}
        />
    )

    return (
        <Design.ActionSheet
            header={<Design.BottomSheetTitleHeader title={title} />}
            keyboardShouldPersistTaps="handled"
            scrollable
        >
            <Design.Stack spacing={16} style={{ paddingVertical: 16 }}>
                <View style={Row}>
                    <Swatch color={parseHex(text)} size={44} />
                    <View style={{ flex: 1 }}>
                        <Design.TextInput
                            errorMessage={
                                isValid ? undefined : 'Such as #5865f2'
                            }
                            onChange={write}
                            placeholder="#5865f2"
                            value={text}
                        />
                    </View>
                </View>
                <ScrollView
                    contentContainerStyle={{ gap: 12 }}
                    horizontal
                    keyboardShouldPersistTaps="handled"
                    showsHorizontalScrollIndicator={false}
                >
                    {QuickColors.map(quick => (
                        <Pressable
                            accessibilityLabel={quick}
                            accessibilityRole="button"
                            key={quick}
                            onPress={() => write(quick)}
                        >
                            <Swatch color={quick} size={36} />
                        </Pressable>
                    ))}
                </ScrollView>
                {slider('Color', 'h', 359, '°')}
                {slider('Strength', 's', 100, '%')}
                {slider('Brightness', 'l', 100, '%')}
                {slider('Opacity', 'a', 100, '%')}
                <Design.Button
                    disabled={!isValid}
                    onPress={() => {
                        onSave(parseHex(text))
                        closeSheet(ColorSheetKey)
                    }}
                    text="Use this color"
                />
                <Design.Button
                    onPress={() => {
                        onSave(undefined)
                        closeSheet(ColorSheetKey)
                    }}
                    text="Use Discord's"
                    variant="secondary"
                />
            </Design.Stack>
        </Design.ActionSheet>
    )
}
