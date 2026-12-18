import { Design } from '@veylcord/discord/design'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { FileBar, PartBar, SearchBar, SelectionBar } from './bars'
import { chooseLanguage, useLanguage } from './choices'
import { copyFile, copyLines } from './copy'
import LanguageList from './LanguageList'
import Lines from './Lines'
import { useSearch } from './search'
import { getNextSize, useSettings } from './settings'
import { useStyles } from './styles'
import { useValue } from './value'
import type { MenuItem } from './bars'
import type { Selection } from './Lines'
import type { Reader } from './reader'
import type { Settings } from './settings'
import type { Value } from './value'

export interface ContentProps {
    url: string
    fileName: string
    reader: Reader
    storage: Settings
    /** If the search is open. */
    searching: Value<boolean>
    /** If the list of languages is open. */
    choosing: Value<boolean>
    onOpenInBrowser(): void
    onClose(): void
}

/** The page below the title. */
export default function Content({
    url,
    fileName,
    reader,
    storage,
    searching,
    choosing,
    onOpenInBrowser,
    onClose,
}: ContentProps) {
    const styles = useStyles()
    const settings = useSettings(storage)
    const file = useSyncExternalStore(reader.subscribe, reader.getState)
    const isSearching = useValue(searching)
    const isChoosing = useValue(choosing)
    const [query, setQuery] = useState('')
    const [position, setPosition] = useState(0)
    const [selection, setSelection] = useState<Selection>()
    const { search, count, isRunning } = useSearch(
        reader,
        isSearching ? query : '',
    )

    const { status, lines, problem } = file
    const { choice, found, highlight } = useLanguage(url, fileName, lines[0]!)
    const menu = useMenu(reader, storage, onOpenInBrowser)
    const readMore = () => void reader.readMore()

    if (isChoosing)
        return (
            <LanguageList
                choice={choice}
                found={found}
                onChoose={id => {
                    chooseLanguage(url, id)
                    choosing.set(false)
                }}
                onClose={() => choosing.set(false)}
            />
        )

    if (status === 'not-text')
        return (
            <Notice
                button="Open in browser"
                onPress={onOpenInBrowser}
                text="This isn't a text file, so there is nothing to read here."
            />
        )

    if (lines.length === 1 && !lines[0]) {
        if (status === 'failed')
            return (
                <Notice
                    button="Try again"
                    onPress={readMore}
                    text={`The file couldn't be loaded. ${problem}`}
                />
            )
        if (status === 'done') return <Notice text="This file is empty." />
        return (
            <View style={[styles.page, styles.center]}>
                <ActivityIndicator size="large" />
            </View>
        )
    }

    function copySelection({ from, to }: Selection) {
        const part = lines.slice(Math.min(from, to), Math.max(from, to) + 1)
        if (copyLines(part)) setSelection(undefined)
    }

    return (
        <View style={styles.page}>
            {isSearching && (
                <SearchBar
                    count={count}
                    isRunning={isRunning}
                    onChange={text => {
                        setQuery(text)
                        setPosition(0)
                    }}
                    onMove={step =>
                        setPosition((position + step + count) % count)
                    }
                    position={position}
                    query={query}
                />
            )}
            <PartBar file={file} onRetry={readMore} />
            <Lines
                current={search?.matches[position]}
                file={file}
                highlight={highlight}
                onNeedMore={() => {
                    // After a problem, the user decides when to go on
                    if (status === 'waiting') readMore()
                }}
                onSelect={setSelection}
                search={search}
                selection={selection}
                settings={settings}
            />
            {selection ? (
                <SelectionBar
                    count={Math.abs(selection.to - selection.from) + 1}
                    onCancel={() => setSelection(undefined)}
                    onCopy={() => copySelection(selection)}
                />
            ) : (
                <FileBar
                    file={file}
                    fileName={fileName}
                    menu={menu}
                    onChooseLanguage={() => choosing.set(true)}
                    onClose={onClose}
                />
            )}
        </View>
    )
}

function useMenu(
    reader: Reader,
    storage: Settings,
    onOpenInBrowser: () => void,
) {
    const { wraps, hasNumbers, textSize } = useSettings(storage)

    return useMemo(() => {
        const larger = getNextSize(textSize, 1)
        const smaller = getNextSize(textSize, -1)
        const look: MenuItem[] = [
            {
                label: wraps ? "Don't wrap long lines" : 'Wrap long lines',
                action: () => void storage.set({ wraps: !wraps }),
            },
            {
                label: hasNumbers ? 'Hide line numbers' : 'Show line numbers',
                action: () => void storage.set({ hasNumbers: !hasNumbers }),
            },
        ]
        if (larger)
            look.push({
                label: 'Larger text',
                action: () => void storage.set({ textSize: larger }),
            })
        if (smaller)
            look.push({
                label: 'Smaller text',
                action: () => void storage.set({ textSize: smaller }),
            })

        return [
            look,
            [
                {
                    label: 'Copy everything',
                    action: () => void copyFile(reader),
                },
                { label: 'Open in browser', action: onOpenInBrowser },
            ],
        ]
    }, [wraps, hasNumbers, textSize])
}

function Notice({
    text,
    button,
    onPress,
}: {
    text: string
    button?: string
    onPress?: () => void
}) {
    const styles = useStyles()

    return (
        <View style={[styles.page, styles.center]}>
            <Design.Text
                color="text-muted"
                style={styles.centerText}
                variant="text-md/medium"
            >
                {text}
            </Design.Text>
            {button && (
                <Design.Button
                    onPress={onPress}
                    text={button}
                    variant="secondary"
                />
            )}
        </View>
    )
}
