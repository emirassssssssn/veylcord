import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react'
import {
    Animated,
    PixelRatio,
    processColor,
    ScrollView,
    Text,
    useWindowDimensions,
    View,
    VirtualizedList,
} from 'react-native'
import { getPalette } from './palette'
import { getRow } from './Row'
import { addRows, createRows, findRow, getTextWidth } from './rows'
import Scrollbar from './Scrollbar'
import { getMarks } from './search'
import { useStyles } from './styles'
import type { TextStyle } from 'react-native'
import type { Highlighter, Kind, Span } from './highlighter'
import type { RowStyles } from './Row'
import type { FileState } from './reader'
import type { Rows } from './rows'
import type { Match, Search } from './search'
import type { Storage } from './settings'

/** The line where the user started, and the one that they went to. */
export interface Selection {
    from: number
    to: number
}

/** Android gets slow if one row has many thousands of letters. */
const MaxColumns = 400

/** How many letters decide how wide one is. */
const SampleSize = 100

/** Downloads more if there are fewer screens than this below. */
const ScreensAhead = 4

/** Letters of other fonts can be a bit wider than planned. */
const Slack = 1.1

/** The space above the first line, and next to the text. */
const Padding = 16

const NoMarks: never[] = []
const NoSpans: Span[] = []

interface Props {
    file: FileState
    settings: Storage
    /** Finds the colors. There are none without it. */
    highlight?: Highlighter
    search?: Search
    /** The match to go to. */
    current?: Match
    selection?: Selection
    onSelect(selection: Selection): void
    onNeedMore(): void
}

export default function Lines({
    file: { lines },
    settings: { wraps, hasNumbers, textSize },
    highlight,
    search,
    current,
    selection,
    onSelect,
    onNeedMore,
}: Props) {
    const colors = useStyles()
    const { fontScale = 1 } = useWindowDimensions()
    const [area, setArea] = useState({ width: 0, height: 0 })
    const [sample, setSample] = useState<{ size: number; width: number }>()

    const list = useRef<VirtualizedList<number>>(null)
    const sideways = useRef<ScrollView>(null)
    const layout = useRef<{ columns: number; rows: Rows }>(undefined)
    /** What is at the top of the screen. */
    const top = useRef({ offset: 0, line: 0, start: 0 })
    const [offset] = useState(() => new Animated.Value(0))

    const fontSize = textSize * fontScale
    const rowHeight = PixelRatio.roundToNearestPixel(fontSize * 1.5)
    const letterWidth = sample ? (sample.width / sample.size) * fontSize : 0
    const isReady = letterWidth > 0 && area.width > 0 && area.height > 0

    const numberWidth = hasNumbers
        ? Math.max(3, String(lines.length).length) * letterWidth + 24
        : Padding
    const columns =
        wraps && isReady
            ? Math.min(
                  MaxColumns,
                  Math.max(
                      8,
                      Math.floor(
                          (area.width - numberWidth - Padding) / letterWidth,
                      ),
                  ),
              )
            : MaxColumns

    if (isReady) {
        if (layout.current?.columns !== columns)
            layout.current = { columns, rows: createRows() }
        addRows(layout.current.rows, lines, columns)
    }
    const rows = layout.current?.rows ?? createRows()
    const contentHeight = rows.lines.length * rowHeight + Padding * 2
    const width = wraps
        ? area.width
        : Math.max(
              area.width,
              numberWidth + (rows.widest + 2) * letterWidth * Slack,
          )
    const textWidth = wraps
        ? (columns + 2) * letterWidth * Slack
        : width - numberWidth

    const styles = useMemo<RowStyles>(() => {
        const font = {
            ...colors.code,
            fontSize,
            lineHeight: rowHeight,
            includeFontPadding: false,
        }
        const palette = getPalette(
            Number(processColor(colors.area.backgroundColor)),
        )
        return {
            row: {
                flexDirection: 'row',
                height: rowHeight,
                paddingLeft: hasNumbers ? 0 : numberWidth,
            },
            number: {
                ...colors.number,
                ...font,
                width: numberWidth,
                paddingRight: 12,
                textAlign: 'right',
            },
            text: { ...colors.text, ...font, width: textWidth },
            selected: colors.selected,
            mark: colors.mark,
            currentMark: colors.currentMark,
            kinds: Object.fromEntries(
                Object.entries(palette).map(([kind, color]) => [
                    kind,
                    { color },
                ]),
            ) as Record<Kind, TextStyle>,
        }
    }, [colors, fontSize, rowHeight, numberWidth, textWidth, hasNumbers])

    const scrollTo = (offset: number) =>
        list.current?.scrollToOffset({ offset, animated: false })

    // Lines break at other places now, so the same text is somewhere else
    useLayoutEffect(() => {
        const { offset, line, start } = top.current
        sideways.current?.scrollTo({ x: 0, animated: false })
        if (offset) scrollTo(findRow(rows, line, start) * rowHeight + Padding)
    }, [columns, rowHeight])

    useEffect(() => {
        if (!current || !isReady) return

        const { line, start } = current
        const row = findRow(rows, line, start)
        scrollTo(Math.max(0, Padding + row * rowHeight - area.height / 3))

        const x =
            getTextWidth(lines[line]!, rows.starts[row]!, start) * letterWidth
        sideways.current?.scrollTo({
            x: wraps || x < area.width / 2 ? 0 : x - area.width / 4,
            animated: false,
        })
    }, [current, isReady])

    function readAhead() {
        const below = contentHeight - top.current.offset - area.height
        if (isReady && below < area.height * ScreensAhead) onNeedMore()
    }
    useEffect(readAhead)

    const selectionRef = useRef(selection)
    selectionRef.current = selection
    const startSelection = useCallback(
        (line: number) => onSelect({ from: line, to: line }),
        [onSelect],
    )
    const changeSelection = useCallback(
        (line: number) => {
            const { current } = selectionRef
            if (current) onSelect({ from: current.from, to: line })
        },
        [onSelect],
    )

    const Row = getRow()
    function renderRow({ index }: { index: number }) {
        const line = rows.lines[index]!
        const start = rows.starts[index]!
        const text = lines[line]!
        const isContinued = rows.lines[index + 1] === line
        const end = isContinued ? rows.starts[index + 1]! : text.length

        return (
            <Row
                isSelected={
                    !!selection &&
                    line >= Math.min(selection.from, selection.to) &&
                    line <= Math.max(selection.from, selection.to)
                }
                line={line}
                marks={
                    search
                        ? getMarks(search, current, line, start, end)
                        : NoMarks
                }
                number={
                    hasNumbers ? (start ? '' : String(line + 1)) : undefined
                }
                onLongPress={startSelection}
                onPress={changeSelection}
                start={start}
                styles={styles}
                text={text.slice(start, end)}
                spans={highlight?.(lines, line) ?? NoSpans}
            />
        )
    }

    return (
        <View
            onLayout={({ nativeEvent: { layout } }) =>
                setArea({ width: layout.width, height: layout.height })
            }
            style={colors.area}
        >
            <View
                importantForAccessibility="no-hide-descendants"
                pointerEvents="none"
                style={{
                    position: 'absolute',
                    flexDirection: 'row',
                    width: 5000,
                    opacity: 0,
                }}
            >
                <Text
                    allowFontScaling={false}
                    onLayout={({ nativeEvent: { layout } }) =>
                        setSample({
                            size: fontSize * SampleSize,
                            width: layout.width,
                        })
                    }
                    style={[colors.code, { fontSize }]}
                >
                    {'0'.repeat(SampleSize)}
                </Text>
            </View>
            {isReady && (
                <ScrollView horizontal ref={sideways} scrollEnabled={!wraps}>
                    <VirtualizedList<number>
                        contentContainerStyle={{ paddingVertical: Padding }}
                        data={rows}
                        getItem={(_: Rows, index: number) => index}
                        getItemCount={(data: Rows) => data.lines.length}
                        getItemLayout={(_: Rows, index: number) => ({
                            index,
                            length: rowHeight,
                            offset: Padding + rowHeight * index,
                        })}
                        initialNumToRender={Math.ceil(area.height / rowHeight)}
                        keyExtractor={index => String(index)}
                        maxToRenderPerBatch={30}
                        onScroll={({ nativeEvent: { contentOffset } }) => {
                            const y = Math.max(0, contentOffset.y)
                            const row = Math.min(
                                Math.max(
                                    0,
                                    Math.floor((y - Padding) / rowHeight),
                                ),
                                rows.lines.length - 1,
                            )
                            offset.setValue(y)
                            top.current = {
                                offset: y,
                                line: rows.lines[row] ?? 0,
                                start: rows.starts[row] ?? 0,
                            }
                            readAhead()
                        }}
                        ref={list}
                        renderItem={renderRow}
                        scrollEventThrottle={16}
                        showsVerticalScrollIndicator={false}
                        style={{ width, height: area.height }}
                        windowSize={5}
                    />
                </ScrollView>
            )}
            {isReady && (
                <Scrollbar
                    contentHeight={contentHeight}
                    getOffset={() => top.current.offset}
                    height={area.height}
                    offset={offset}
                    onScroll={scrollTo}
                />
            )}
        </View>
    )
}
