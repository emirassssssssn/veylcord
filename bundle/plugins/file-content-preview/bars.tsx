import SearchInput from '@veylcord/components/SearchInput'
import { Design } from '@veylcord/discord/design'
import { View } from 'react-native'
import IconButton from './IconButton'
import { useBottomSpace, useStyles } from './styles'
import type { ComponentType, ReactNode } from 'react'
import type { FileState } from './reader'

export interface MenuItem {
    label: string
    action(): void
}

/** Writes numbers as `12,345`. */
const showNumber = (value: number) =>
    String(value).replace(/\B(?=(\d{3})+$)/g, ',')

const showLineCount = (count: number) =>
    `${showNumber(count)} ${count === 1 ? 'line' : 'lines'}`

/** Computers also show no less than one kilobyte. */
export function showSize(bytes: number) {
    const size = Math.ceil(bytes / 1024)
    return size < 1024 ? `${size} KB` : `${(size / 1024).toFixed(1)} MB`
}

/** Finds words in the file. */
export function SearchBar({
    query,
    position,
    count,
    isRunning,
    onChange,
    onMove,
}: {
    query: string
    position: number
    count: number
    isRunning: boolean
    onChange(query: string): void
    onMove(step: 1 | -1): void
}) {
    const styles = useStyles()
    const empty = isRunning ? 'Searching' : 'Not found'

    return (
        <View style={styles.topBar}>
            <View style={styles.grow}>
                <SearchInput autoFocus onChange={onChange} value={query} />
            </View>
            {!!query && (
                <Design.Text
                    color="text-muted"
                    style={{ marginLeft: 8 }}
                    variant="text-sm/medium"
                >
                    {count
                        ? `${position + 1}/${count}${isRunning ? '+' : ''}`
                        : empty}
                </Design.Text>
            )}
            <IconButton
                icon="ChevronSmallUpIcon"
                isDisabled={!count}
                label="Previous match"
                onPress={() => onMove(-1)}
            />
            <IconButton
                icon="ChevronSmallDownIcon"
                isDisabled={!count}
                label="Next match"
                onPress={() => onMove(1)}
            />
        </View>
    )
}

/** Stays above the buttons or the line of the phone. */
function BottomBar({ children }: { children: ReactNode }) {
    const styles = useStyles()

    return (
        <View style={[styles.bottomBar, { paddingBottom: useBottomSpace() }]}>
            <View style={styles.bottomRow}>{children}</View>
        </View>
    )
}

/** The bar below a file, as in the chats of computers. */
export function FileBar({
    fileName,
    file: { size, encoding },
    menu,
    onChooseLanguage,
    onClose,
}: {
    fileName: string
    file: FileState
    /** One list for each group. */
    menu: MenuItem[][]
    onChooseLanguage(): void
    onClose(): void
}) {
    const styles = useStyles()
    const { ContextMenu } = Design as unknown as {
        ContextMenu: ComponentType<{
            items: MenuItem[][]
            children(props: object): ReactNode
        }>
    }
    const about = [
        size !== undefined && showSize(size),
        encoding !== 'UTF-8' && encoding,
    ]
        .filter(Boolean)
        .join(', ')

    return (
        <BottomBar>
            <View style={styles.grow}>
                <Design.Text
                    color="text-default"
                    lineClamp={1}
                    variant="text-md/medium"
                >
                    {fileName}
                </Design.Text>
                <Design.Text color="text-muted" variant="text-xs/normal">
                    {about}
                </Design.Text>
            </View>
            <IconButton
                fileIcon="language"
                label="Change language"
                onPress={onChooseLanguage}
            />
            <IconButton
                fileIcon="close"
                label="Back to chat"
                onPress={onClose}
            />
            <ContextMenu items={menu}>
                {props => (
                    <IconButton
                        {...props}
                        fileIcon="more"
                        label="More options"
                    />
                )}
            </ContextMenu>
        </BottomBar>
    )
}

/** Tells if a part of the file is missing. */
export function PartBar({
    file: { status, problem },
    onRetry,
}: {
    file: FileState
    onRetry(): void
}) {
    const styles = useStyles()
    if (status !== 'failed' && status !== 'full') return null

    return (
        <View style={styles.noticeRow}>
            <Design.Text
                color="text-muted"
                style={styles.grow}
                variant="text-xs/medium"
            >
                {status === 'full'
                    ? 'This file is very long, so only its start is here.'
                    : `The rest couldn't be loaded. ${problem}`}
            </Design.Text>
            {status === 'failed' && (
                <Design.Button
                    onPress={onRetry}
                    size="sm"
                    text="Try again"
                    variant="secondary"
                />
            )}
        </View>
    )
}

export function SelectionBar({
    count,
    onCopy,
    onCancel,
}: {
    count: number
    onCopy(): void
    onCancel(): void
}) {
    const styles = useStyles()

    return (
        <BottomBar>
            <Design.Text
                color="text-default"
                style={styles.grow}
                variant="text-sm/medium"
            >
                {`${showLineCount(count)} selected. Tap another line to select up to it.`}
            </Design.Text>
            <IconButton icon="CopyIcon" label="Copy" onPress={onCopy} />
            <IconButton icon="XSmallIcon" label="Cancel" onPress={onCancel} />
        </BottomBar>
    )
}
