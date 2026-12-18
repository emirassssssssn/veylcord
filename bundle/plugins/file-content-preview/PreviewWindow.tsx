import { getAssetIdByName } from '@veylcord/assets'
import { Design } from '@veylcord/discord/design'
import { lookupModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { useEffect, useMemo, useState } from 'react'
import Content from './Content'
import { createReader } from './reader'
import { createValue, useValue } from './value'
import type { ComponentType } from 'react'
import type { Settings } from './settings'
import type { Value } from './value'

export interface WindowProps {
    url: string
    fileName: string
    storage: Settings
    /** Starts with the list of languages. */
    isChoosing: boolean
    onOpenInBrowser(): void
}

/** Parts of Discord's design that Veylcord has no exact types for. */
interface Parts {
    Modal: ComponentType<{
        initialRouteName: string
        screens: Record<string, object>
    }>
    ContextMenu: ComponentType<any>
    HeaderActionButton: ComponentType<{
        accessibilityLabel: string
        source?: number
        onPress?: () => void
    }>
    getHeaderCloseButton(close: () => void): unknown
}

interface ModalActions {
    pushLazy(
        component: Promise<{ default: ComponentType<any> }>,
        props: object,
        key: string,
    ): unknown
    popWithKey(key: string): void
}

/** The same one as Discord's own preview has. */
const WindowKey = 'PlaintextFilePreview'

const getParts = () => Design as unknown as Parts

const getModalActions = () =>
    lookupModuleWithImportedPath<{ default: ModalActions }>(
        'actions/ModalActionCreators.tsx',
    )[0]?.default

const close = () => getModalActions()?.popWithKey(WindowKey)

/** Shows a file. Returns if Discord still has everything for it. */
export function openWindow(props: WindowProps) {
    const actions = getModalActions()
    const parts = getParts()
    if (
        !actions ||
        !parts.Modal ||
        !parts.ContextMenu ||
        !parts.HeaderActionButton ||
        !parts.getHeaderCloseButton
    )
        return false

    actions.pushLazy(
        Promise.resolve({ default: PreviewWindow }),
        props,
        WindowKey,
    )
    return true
}

function PreviewWindow({ url, isChoosing, ...props }: WindowProps) {
    const { Modal, getHeaderCloseButton } = getParts()
    const [reader] = useState(() => createReader(url))
    const [searching] = useState(() => createValue(false))
    const [choosing] = useState(() => createValue(isChoosing))

    useEffect(() => {
        void reader.readMore()
        return reader.close
    }, [reader])

    // Discord makes the page new if this changes, so it stays the same
    const screens = useMemo(
        () => ({
            PREVIEW: {
                title: 'File preview',
                headerLeft: getHeaderCloseButton(close),
                headerRight: () => <SearchButton searching={searching} />,
                render: () => (
                    <Content
                        {...props}
                        choosing={choosing}
                        onClose={close}
                        reader={reader}
                        searching={searching}
                        url={url}
                    />
                ),
            },
        }),
        [reader],
    )

    return <Modal initialRouteName="PREVIEW" screens={screens} />
}

function SearchButton({ searching }: { searching: Value<boolean> }) {
    const { HeaderActionButton } = getParts()
    const isSearching = useValue(searching)

    return (
        <HeaderActionButton
            accessibilityLabel={isSearching ? 'Close search' : 'Search'}
            onPress={() => searching.set(!isSearching)}
            source={getAssetIdByName(
                isSearching ? 'XSmallIcon' : 'MagnifyingGlassIcon',
                'png',
            )}
        />
    )
}
