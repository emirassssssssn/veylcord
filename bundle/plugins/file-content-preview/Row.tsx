import { memo } from 'react'
import { Pressable, Text } from 'react-native'
import { getPieces } from './pieces'
import { showTabs } from './rows'
import type { TextStyle, ViewStyle } from 'react-native'
import type { Kind, Span } from './highlighter'
import type { Piece } from './pieces'
import type { Mark } from './search'

export interface RowStyles {
    row: ViewStyle
    number: TextStyle
    text: TextStyle
    selected: ViewStyle
    mark: TextStyle
    currentMark: TextStyle
    kinds: Record<Kind, TextStyle>
}

export interface RowProps {
    line: number
    /** Empty if the row continues a line. */
    number?: string
    text: string
    /** Where the text starts in its line. */
    start: number
    /** The colors of the whole line. */
    spans: Span[]
    marks: Mark[]
    isSelected: boolean
    styles: RowStyles
    onPress(line: number): void
    onLongPress(line: number): void
}

const createRow = () =>
    memo(function FilePreviewRow({
        line,
        number,
        text,
        start,
        spans,
        marks,
        isSelected,
        styles,
        onPress,
        onLongPress,
    }: RowProps) {
        return (
            <Pressable
                onLongPress={() => onLongPress(line)}
                onPress={() => onPress(line)}
                style={[styles.row, isSelected && styles.selected]}
            >
                {number !== undefined && (
                    <Text
                        allowFontScaling={false}
                        numberOfLines={1}
                        style={styles.number}
                    >
                        {number}
                    </Text>
                )}
                <Text
                    allowFontScaling={false}
                    ellipsizeMode="clip"
                    numberOfLines={1}
                    style={styles.text}
                >
                    {getPieces(start, text.length, spans, marks).map(piece => {
                        const part = showTabs(
                            text.slice(piece.start, piece.end),
                        )
                        const style = getStyle(piece, styles)
                        return style ? (
                            <Text key={piece.start} style={style}>
                                {part}
                            </Text>
                        ) : (
                            part
                        )
                    })}
                </Text>
            </Pressable>
        )
    })

let Row: ReturnType<typeof createRow> | undefined

/** Rows only draw again if something in them changed. */
export const getRow = () => (Row ??= createRow())

function getStyle(
    { kind, mark }: Piece,
    { kinds, mark: marked, currentMark }: RowStyles,
) {
    const color = kind && kinds[kind]
    if (!mark) return color
    return mark.isCurrent ? currentMark : [color, marked]
}
