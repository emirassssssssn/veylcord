import { Design } from '@veylcord/discord/design'
import { useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { fromHsla, toHsla } from '../language/color'
import { toName } from '../language/edit'
import { useLatest } from './model'
import {
    closeSheet,
    Hint,
    NumberSlider,
    openSheet,
    RowStyle,
    Sheet,
    Swatch,
    SwatchButtons,
} from './ui'
import {
    checkValue,
    Fonts,
    fromSliderValue,
    getRange,
    getVariableColors,
    showValue,
    toSliderValue,
} from './values'
import type { Hsla } from '../language/color'
import type { CompiledTheme } from '../language/theme'
import type { ValueInfo } from './values'

const SheetKey = 'VALUE'

/** Discord's text fields give everything that they don't know to the one of React Native. */
const CodeKeyboard: object = { autoCapitalize: 'none', autoCorrect: false }
const StartColor = '#5865f2'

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
].map(color => ({ name: color, color }))

export interface ValueSheetProps extends ValueInfo {
    title: string
    subtitle?: string
    /** What the theme says now, if it says something. */
    text: string | undefined
    code: string
    theme: CompiledTheme
    /** @param text Nothing takes the value out of the theme. */
    onSave(text: string | undefined): void
}

/** Asks for one value. Everything that works in the code works here too. */
export const openValue = (props: ValueSheetProps) =>
    openSheet(SheetKey, ValueSheet, props)

function ValueSheet(props: ValueSheetProps) {
    const { code, kind, onSave, own, subtitle, theme, title, words = [] } = props
    const [text, showText] = useState(
        props.text ?? (typeof own === 'string' ? toText(own) : `${own ?? ''}`),
    )
    const { mistake, result } = checkValue(theme, text, props)

    /** What was chosen last, even if it isn't on the screen yet. */
    const latest = useRef(text)
    const setText = useLatest((next: string) => {
        latest.current = next
        showText(next)
    })

    function finish(value: string | undefined) {
        onSave(value)
        closeSheet(SheetKey)
    }

    return (
        <Sheet subtitle={subtitle} title={title}>
            <View style={RowStyle}>
                {kind.type === 'color' && (
                    <Swatch
                        color={typeof result === 'string' ? result : undefined}
                        size={44}
                    />
                )}
                <View style={{ flex: 1 }}>
                    <Design.TextInput
                        {...CodeKeyboard}
                        errorMessage={text ? mistake : undefined}
                        onChange={setText}
                        placeholder={
                            kind.type === 'color' ? StartColor : 'A value'
                        }
                        value={text}
                    />
                </View>
            </View>

            {kind.type === 'color' && (
                <ColorFields
                    code={code}
                    color={typeof result === 'string' ? result : undefined}
                    onChange={setText}
                    theme={theme}
                />
            )}
            {(kind.type === 'number' || kind.type === 'size') && (
                <NumberField
                    onChange={setText}
                    own={own}
                    info={props}
                    value={result}
                />
            )}
            {kind.type === 'word' && (
                <Design.TableRadioGroup
                    onChange={(word: string) => setText(toText(word))}
                    value={typeof result === 'string' ? result : undefined}
                >
                    {kind.words.map(word => (
                        <Design.TableRadioRow
                            key={word}
                            label={word}
                            value={word}
                        />
                    ))}
                </Design.TableRadioGroup>
            )}
            {kind.type === 'font' && (
                <Design.TableRadioGroup
                    onChange={(font: string) => setText(toText(font))}
                    value={typeof result === 'string' ? result : undefined}
                >
                    {Fonts.map(({ about, name }) => (
                        <Design.TableRadioRow
                            key={name}
                            label={name}
                            subLabel={about}
                            value={name}
                        />
                    ))}
                </Design.TableRadioGroup>
            )}

            {words.map(word => (
                <Design.Button
                    key={word}
                    onPress={() => setText(word)}
                    size="sm"
                    text={word}
                    variant={text === word ? 'primary' : 'secondary'}
                />
            ))}
            <Hint>
                {own === undefined
                    ? 'default keeps what Discord has.'
                    : `Discord has ${showValue(own, kind)} here. In a value that is own(), and default keeps it.`}
            </Hint>
            <Design.Button
                disabled={mistake !== undefined}
                onPress={() => finish(latest.current.trim())}
                text="Save"
            />
            {props.text !== undefined && (
                <Design.Button
                    onPress={() => finish(undefined)}
                    text="Take it out of the theme"
                    variant="secondary"
                />
            )}
        </Sheet>
    )
}

/** Words with special letters need quotes, colors don't. */
const toText = (word: string) =>
    word.startsWith('#') || /^-?[\d.]+%?$/.test(word) ? word : toName(word)

function NumberField({
    info: { kind },
    onChange,
    own,
    value,
}: {
    info: ValueInfo
    onChange(text: string): void
    own: unknown
    value: string | number | undefined
}) {
    const ownNumber = typeof own === 'number' ? own : 0
    // The slider shouldn't get another length while it moves
    const [range] = useState(() =>
        getRange(kind, typeof value === 'number' ? value : ownNumber),
    )
    if (!range) return null

    const current =
        toSliderValue(value, range) ??
        toSliderValue(ownNumber, range) ??
        range.min
    return (
        <NumberSlider
            label="Size"
            max={range.max}
            min={range.min}
            onChange={next => onChange(fromSliderValue(next, range))}
            step={range.step}
            text={value === undefined ? '-' : showValue(value, kind)}
            value={current}
        />
    )
}

function ColorFields({
    code,
    color,
    onChange,
    theme,
}: {
    code: string
    color: string | undefined
    onChange(text: string): void
    theme: CompiledTheme
}) {
    // The sliders are the source, as a hex color can't hold every position of them
    const [state, setState] = useState(() => {
        const start = color ?? StartColor
        return { color: start, hsla: toHsla(start) }
    })
    let { hsla } = state
    if (color && color !== state.color) {
        hsla = toHsla(color)
        setState({ color, hsla })
    }

    const variables = useMemo(
        () => getVariableColors(code, theme),
        [code, theme],
    )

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
            onChange={value => {
                const next = { ...hsla, [key]: value }
                const hex = fromHsla(next)
                setState({ color: hex, hsla: next })
                onChange(hex)
            }}
            text={`${Math.round(hsla[key])}${unit}`}
            value={hsla[key]}
        />
    )

    return (
        <>
            {variables.length > 0 && (
                <SwatchButtons colors={variables} onPress={onChange} />
            )}
            <SwatchButtons colors={QuickColors} onPress={onChange} />
            {slider('Color', 'h', 359, '°')}
            {slider('Strength', 's', 100, '%')}
            {slider('Brightness', 'l', 100, '%')}
            {slider('Opacity', 'a', 100, '%')}
        </>
    )
}

/// PLAIN TEXT

const TextKey = 'TEXT'

interface TextSheetProps {
    title: string
    about?: string
    text: string
    placeholder: string
    /** @returns What is wrong with the text. */
    check(text: string): string | undefined
    onSave(text: string): void
}

export const openText = (props: TextSheetProps) =>
    openSheet(TextKey, TextSheet, props)

function TextSheet({
    about,
    check,
    onSave,
    placeholder,
    text: start,
    title,
}: TextSheetProps) {
    const [text, setText] = useState(start)
    const mistake = check(text.trim())

    return (
        <Sheet title={title}>
            <Design.TextInput
                {...CodeKeyboard}
                errorMessage={text ? mistake : undefined}
                onChange={setText}
                placeholder={placeholder}
                value={text}
            />
            {about && <Hint>{about}</Hint>}
            <Design.Button
                disabled={mistake !== undefined}
                onPress={() => {
                    onSave(text.trim())
                    closeSheet(TextKey)
                }}
                text="Save"
            />
        </Sheet>
    )
}
