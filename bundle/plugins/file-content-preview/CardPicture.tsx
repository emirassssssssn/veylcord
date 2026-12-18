import {
    Component,
    useEffect,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react'
import { View } from 'react-native'
import { CardButtons, getButtonPlace, Sizes } from './card-layout'
import { IconSize } from './icons'
import { Fonts } from './styles'
import { getDrawing, IconPath } from './svg'
import type { ReactNode } from 'react'
import type { CardColors } from './card-colors'
import type { Box, CardLayout } from './card-layout'
import type { Painter, PictureJob } from './painter'
import type { SvgHandle } from './svg'

/** In milliseconds, before the plugin tries to draw a picture in another way. */
const RetryDelay = 2000

/**
 * Draws the next picture that a chat needs.
 *
 * Android only turns drawings into pictures that are on the screen.
 */
export function PictureDrawer({ painter }: { painter: Painter }) {
    const job = useSyncExternalStore(painter.subscribe, painter.getJob)
    return job ? (
        <Guard key={job.id} onError={job.fail}>
            <CurrentPicture job={job} />
        </Guard>
    ) : null
}

/** A problem here must not close the chat. */
class Guard extends Component<
    { children: ReactNode; onError(error: unknown): void },
    { hasFailed: boolean }
> {
    state = { hasFailed: false }

    static getDerivedStateFromError = () => ({ hasFailed: true })

    componentDidCatch(error: unknown) {
        this.props.onError(error)
    }

    render(): ReactNode {
        return this.state.hasFailed ? null : this.props.children
    }
}

/**
 * The drawing is as small as a dot, and the picture still gets its full size.
 * If that doesn't work on a phone, it gets as large as the picture, but the
 * user can't see it.
 */
function CurrentPicture({ job }: { job: PictureJob }) {
    const [isLarge, setIsLarge] = useState(false)

    useEffect(() => {
        const timer = setTimeout(() => setIsLarge(true), RetryDelay)
        return () => clearTimeout(timer)
    }, [])

    return (
        <View
            collapsable={false}
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: isLarge ? job.layout.width : 1,
                height: isLarge ? job.layout.height : 1,
                opacity: 0.01,
            }}
        >
            <CardPicture
                isLarge={isLarge}
                job={job}
                key={String(isLarge)}
                onEmpty={() => (isLarge ? job.fail() : setIsLarge(true))}
            />
        </View>
    )
}

function CardPicture({
    job,
    isLarge,
    onEmpty,
}: {
    job: PictureJob
    isLarge: boolean
    onEmpty(): void
}) {
    const { Svg } = getDrawing()!
    const svg = useRef<SvgHandle>(null)
    const { layout, colors, size } = job

    useEffect(() => {
        let isOpen = true
        job.start()
        svg.current!.toDataURL(png => {
            if (!job.finish(png) && isOpen) onEmpty()
        }, size)
        return () => {
            isOpen = false
        }
        // Once for each drawing
    }, [])

    return (
        <Svg
            height={isLarge ? layout.height : 1}
            ref={svg}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            width={isLarge ? layout.width : 1}
        >
            {layout.boxes.map(box => (
                <CardBox
                    box={box}
                    colors={colors}
                    key={box.y}
                    layout={layout}
                />
            ))}
        </Svg>
    )
}

/** The outline of a box, or of a part of it with only two round corners. */
function getOutline(width: number, top: number, bottom: number, isTop = false) {
    const r = Sizes.corner
    return isTop
        ? `M0 ${bottom}V${top + r}a${r} ${r} 0 0 1 ${r} ${-r}H${width - r}` +
              `a${r} ${r} 0 0 1 ${r} ${r}V${bottom}z`
        : `M0 ${top}H${width}V${bottom - r}a${r} ${r} 0 0 1 ${-r} ${r}H${r}` +
              `a${r} ${r} 0 0 1 ${-r} ${-r}z`
}

function CardBox({
    box,
    layout,
    colors,
}: {
    box: Box
    layout: CardLayout
    colors: CardColors
}) {
    const { Path, Rect, Text, TSpan } = getDrawing()!
    const { width, textSize } = layout
    const { y, height, textHeight, rows, scrollbar, name, about } = box
    const middle = y + textHeight
    const bottom = y + height

    return (
        <>
            <Path d={getOutline(width, y, middle, true)} fill={colors.area} />
            <Path d={getOutline(width, middle, bottom)} fill={colors.footer} />
            <Path
                d={`M0 ${middle}H${width}`}
                stroke={colors.border}
                strokeWidth={1}
            />
            {rows.map(row => (
                <Text
                    fill={colors.text}
                    fontFamily={Fonts.code}
                    fontSize={textSize}
                    key={row.y}
                >
                    {row.words.map(({ x, text, kind }) => (
                        <TSpan
                            fill={kind ? colors.kinds[kind] : colors.text}
                            key={x}
                            x={x}
                            y={y + row.y}
                        >
                            {text}
                        </TSpan>
                    ))}
                </Text>
            ))}
            <Rect
                fill={colors.scrollbar}
                height={scrollbar.height}
                rx={Sizes.scrollbar / 2}
                width={Sizes.scrollbar}
                x={width - Sizes.scrollbar - Sizes.scrollbarMargin}
                y={y + scrollbar.y}
            />
            <Text
                fill={colors.name}
                fontFamily={Fonts.name}
                fontSize={Sizes.name}
                x={Sizes.footerPadding}
                y={middle + 27}
            >
                {name}
            </Text>
            <Text
                fill={colors.about}
                fontFamily={Fonts.size}
                fontSize={Sizes.about}
                x={Sizes.footerPadding}
                y={middle + 45}
            >
                {about}
            </Text>
            {CardButtons.map((button, index) => {
                const place = getButtonPlace(layout, box, index)
                return (
                    <IconPath
                        color={colors.icon}
                        key={button}
                        name={button}
                        transform={`translate(${place.x} ${y + place.y}) scale(${Sizes.icon / IconSize})`}
                    />
                )
            })}
            <Rect
                fill="none"
                height={height - 1}
                rx={Sizes.corner}
                stroke={colors.border}
                strokeWidth={1}
                width={width - 1}
                x={0.5}
                y={y + 0.5}
            />
        </>
    )
}
