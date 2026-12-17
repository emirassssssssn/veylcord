import Page from '@veylcord/components/Page'
import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { Design } from '@veylcord/discord/design'
import {
    createContext,
    useDeferredValue,
    useEffect,
    useLayoutEffect,
    useMemo,
    useState,
} from 'react'
import {
    ActivityIndicator,
    BackHandler,
    Pressable,
    ScrollView,
    View,
} from 'react-native'
import { getGuard } from './guard'
import { RowStyle } from './ui'
import type { Context, ReactNode } from 'react'

/**
 * Pages inside of the plugin's page.
 *
 * The ones below stay as they are, so their lists don't jump back to the top.
 * They are only drawn again when they are back on the screen.
 */

/** What one page can do. Does nothing anymore while another page is above it. */
export interface Navigation {
    /** @param create Gets what the new page can do. */
    open(create: (nav: Navigation) => ReactNode): void
    back(): void
}

/** Tells a page whether it is the one on the screen, without drawing it again. */
export interface Place {
    isShown(): boolean
    onShow(listener: () => void): () => void
}

function createPlace() {
    const listeners = new Set<() => void>()
    let isShown = true
    return {
        isShown: () => isShown,
        onShow(listener: () => void) {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        },
        set(next: boolean) {
            if (next === isShown) return
            isShown = next
            if (isShown) for (const listener of [...listeners]) listener()
        },
    }
}

let PlaceContext: Context<Place> | undefined
export const getPlaceContext = () =>
    (PlaceContext ??= createContext<Place>(createPlace()))

interface OpenPage {
    page: ReactNode
    place: ReturnType<typeof createPlace>
}
const createPage = (page: ReactNode): OpenPage => ({
    page,
    place: createPlace(),
})

export function Pages({
    children,
}: {
    /** Draws the first page. */
    children(nav: Navigation): ReactNode
}) {
    const [pages, setPages] = useState<OpenPage[]>([])
    const { first, goBack } = useMemo(() => {
        /** @param level How many pages are open when this one is on the top. */
        const createNavigation = (level: number): Navigation => ({
            // While the phone is busy, the same tap can come more than once
            open(create) {
                setPages(pages =>
                    pages.length === level
                        ? [...pages, createPage(create(createNavigation(level + 1)))]
                        : pages,
                )
            },
            back() {
                setPages(pages =>
                    pages.length === level ? pages.slice(0, -1) : pages,
                )
            },
        })
        return {
            first: createPage(children(createNavigation(0))),
            goBack: () => setPages(pages => pages.slice(0, -1)),
        }
        // The first page stays the same for as long as this is open
    }, [])

    const isFirst = !pages.length
    useEffect(() => {
        if (isFirst) return
        const { remove } = BackHandler.addEventListener(
            'hardwareBackPress',
            () => {
                goBack()
                return true
            },
        )
        return () => remove()
    }, [isFirst, goBack])

    useLayoutEffect(() => {
        for (const [i, { place }] of [first, ...pages].entries())
            place.set(i === pages.length)
    }, [first, pages])

    const Place = getPlaceContext()
    const Guard = getGuard()
    return [first, ...pages].map(({ page, place }, i) => (
        <View
            key={i}
            style={{ flex: 1, display: i === pages.length ? 'flex' : 'none' }}
        >
            <Place.Provider value={place}>
                <Guard onBack={i ? goBack : undefined}>{page}</Guard>
            </Place.Provider>
        </View>
    ))
}

/** The frame of a page. */
export function Screen({
    children,
    isList,
    nav,
    title,
    top,
}: {
    children: ReactNode
    /** The page has a list that moves by itself. */
    isList?: boolean
    /** Nothing for the first page, as that one has no way back. */
    nav?: Navigation
    title?: string
    /** Stays there while the rest moves. */
    top?: ReactNode
}) {
    // The frame answers the tap right away, and the rest comes as soon as it is ready
    const isReady = useDeferredValue(true, false)

    return (
        <Page spacing={16}>
            {nav && title && (
                <View style={RowStyle}>
                    <Pressable
                        accessibilityLabel="Back"
                        accessibilityRole="button"
                        hitSlop={12}
                        onPress={nav.back}
                    >
                        <TableRowAssetIcon name="ArrowLargeLeftIcon" />
                    </Pressable>
                    <View style={{ flex: 1 }}>
                        <Design.Text
                            color="text-strong"
                            lineClamp={1}
                            variant="heading-lg/bold"
                        >
                            {title}
                        </Design.Text>
                    </View>
                </View>
            )}
            {!isReady ? (
                <Loading />
            ) : (
                <>
                    {top}
                    {isList ? (
                        <View style={{ flex: 1 }}>{children}</View>
                    ) : (
                        <ScrollView
                            keyboardShouldPersistTaps="handled"
                            style={{ flex: 1 }}
                        >
                            <Design.Stack
                                spacing={24}
                                style={{ paddingBottom: 48 }}
                            >
                                {children}
                            </Design.Stack>
                        </ScrollView>
                    )}
                </>
            )}
        </Page>
    )
}

export const Loading = () => <ActivityIndicator style={{ paddingTop: 48 }} />
