import SearchInput from '@veylcord/components/SearchInput'
import { useDeferredValue, useMemo, useState } from 'react'
import { FlatList } from 'react-native'
import { useLatest } from './model'
import { Screen } from './navigation'
import { Chips, Hint } from './ui'
import type { ReactElement, ReactNode } from 'react'
import type { Navigation } from './navigation'

/** Lists that can have thousands of rows. */

interface RowPlace {
    end: boolean
    start: boolean
}

interface ListProps {
    empty?: ReactElement
    footer?: ReactElement | null
    header?: ReactElement | null
    /** More than one puts them next to each other. */
    columns?: number
    names: readonly string[]
    /** Has to be the same function until the rows look different. */
    renderRow(name: string, place: RowPlace): ReactElement
}

/** Draws what is on the screen, and only a bit above and below it. */
export const List = ({
    columns = 1,
    empty,
    footer,
    header,
    names,
    renderRow,
}: ListProps) =>
    useMemo(
        () => (
            <FlatList
                contentContainerStyle={{ paddingBottom: 48 }}
                data={names}
                initialNumToRender={columns > 1 ? 8 : 10}
                key={columns}
                keyboardShouldPersistTaps="handled"
                keyExtractor={getSame}
                ListEmptyComponent={empty}
                ListFooterComponent={footer}
                ListHeaderComponent={header}
                maxToRenderPerBatch={columns > 1 ? 4 : 6}
                numColumns={columns}
                renderItem={({ index, item }) =>
                    renderRow(item, {
                        end: index === names.length - 1,
                        start: index === 0,
                    })
                }
                windowSize={5}
            />
        ),
        [columns, empty, footer, header, names, renderRow],
    )

const getSame = (name: string) => name

export const All = 'All'
export const Changed = 'Changed'

interface SearchScreenProps extends Omit<ListProps, 'empty' | 'names'> {
    /** What to say if there is nothing. */
    empty(group: string): string
    /** What to choose from above the list. The first one is there at the start. */
    groups?: readonly string[]
    /** Has to be the same function until there are other names. */
    getNames(group: string): readonly string[]
    /** Something is still loading. */
    loading?: ReactNode
    nav: Navigation
    title: string
}

/** A page with a list that somebody can search through. */
export function SearchScreen({
    empty,
    getNames,
    groups,
    header,
    loading,
    nav,
    title,
    ...list
}: SearchScreenProps) {
    const [text, setText] = useState('')
    const [group, setGroup] = useState(groups?.[0] ?? All)
    const choose = useLatest(setGroup)

    // The field and the buttons answer at once, and the list comes behind them
    const search = useDeferredValue(text).trim().toLowerCase()
    const shownGroup = useDeferredValue(group)

    const names = useMemo(
        () => getNames(shownGroup),
        [getNames, shownGroup],
    )
    const keys = useMemo(() => names.map(name => name.toLowerCase()), [names])
    const found = useMemo(() => {
        if (!search) return names
        const words = search.split(/[\s_.]+/)
        return names.filter((_, i) =>
            words.every(word => keys[i]!.includes(word)),
        )
    }, [keys, names, search])

    const emptyText = empty(shownGroup)
    const emptyHint = useMemo(() => <Hint>{emptyText}</Hint>, [emptyText])

    return (
        <Screen
            isList
            nav={nav}
            title={title}
            top={
                <>
                    <SearchInput onChange={setText} value={text} />
                    {groups && (
                        <Chips
                            chosen={group}
                            names={groups}
                            onPress={choose}
                        />
                    )}
                </>
            }
        >
            {loading ?? (
                <List
                    {...list}
                    empty={emptyHint}
                    header={search ? undefined : header}
                    // Starts at the top again
                    key={shownGroup}
                    names={found}
                />
            )}
        </Screen>
    )
}

/** Sorts like a person would, so `NEUTRAL_5` comes before `NEUTRAL_10`. */
export const sortNames = (names: readonly string[]): string[] =>
    // Sorting by the rules of a language asks the phone for each pair of names
    names
        .map(name => ({
            key: name
                .toLowerCase()
                .replace(/_/g, ' ')
                .replace(/\d+/g, digits => digits.padStart(4, '0')),
            name,
        }))
        .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
        .map(({ name }) => name)
