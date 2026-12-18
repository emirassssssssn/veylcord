import { getModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { instead } from '@veylcord/patcher'
import { Linking } from 'react-native'
import { addCards } from './chat'
import { canHaveText, getFileName, isTextFile } from './file-types'
import MenuItems, { getFiles } from './MenuItems'
import { addToMenu } from './menu'
import { openWindow } from './PreviewWindow'
import SettingsPage from './SettingsPage'
import { Defaults } from './settings'
import type { ReactNode } from 'react'
import type { Message } from './MenuItems'
import type { Storage } from './settings'

/** Where Discord has the parts that the plugin changes. */
const Paths = {
    types: 'modules/messages/PlaintextFilePreviewHelpers.tsx',
    opener: 'modules/media/native/openPlaintextFilePreview.tsx',
    taps: 'components_native/chat/contentHandlers.tsx',
    menu: 'modules/messages/native/long_press/LongPressMessageActionSheet.tsx',
}

interface File {
    url: string
    fileName: string
}

interface TypesModule {
    /** Discord shows a button for its preview on these files. */
    isPlaintextPreviewableFile(fileName: string): boolean
}

interface OpenerModule {
    openPlaintextFilePreview(file: File): unknown
}

interface TapEvent {
    nativeEvent?: { data?: { attachmentUrl?: string; fileName?: string } }
}

interface TapHandlers {
    /** Opens the browser. */
    onTapAttachmentLink(event: TapEvent): unknown
    /** Gets a new link if it's too old, and opens the preview. */
    onTapAttachmentTextPreview(event: TapEvent): unknown
}

interface MenuModule {
    default(props: { message?: Message }): ReactNode
}

/** Files that aren't sent yet have another kind of address. */
const isOnline = (url?: string): url is string => /^https?:/.test(url ?? '')

export default plugin<{ jsonStorage: Storage }>({
    jsonStorage: { load: true, default: Defaults },
    start({ cleanup, jsonStorage, logger }) {
        const getSettings = () => ({ ...Defaults, ...jsonStorage.cache })
        let isKnown: (fileName: string) => boolean = () => false
        let handlers: TapHandlers | undefined
        let openLink: TapHandlers['onTapAttachmentLink'] | undefined
        /** The next window starts with the list of languages. */
        let isChoosing = false

        const isText = (fileName: string) =>
            isTextFile(fileName, isKnown, getSettings().moreTypes)

        const openInBrowser = (url: string) =>
            openLink
                ? openLink({ nativeEvent: { data: { attachmentUrl: url } } })
                : Linking.openURL(url)

        function openFile({ url, fileName }: File) {
            const startsWithLanguages = isChoosing
            isChoosing = false
            return openWindow({
                url,
                fileName: fileName || getFileName(url),
                storage: jsonStorage,
                isChoosing: startsWithLanguages,
                onOpenInBrowser: () => openInBrowser(url),
            })
        }

        /** Goes through Discord, as it knows how to get a new link. */
        function showFile(
            { url, fileName }: File,
            startsWithLanguages = false,
        ) {
            isChoosing = startsWithLanguages
            if (handlers)
                handlers.onTapAttachmentTextPreview({
                    nativeEvent: { data: { attachmentUrl: url, fileName } },
                })
            else openFile({ url, fileName })
        }

        function changeTypes(exports: TypesModule) {
            isKnown = exports.isPlaintextPreviewableFile
            cleanup(
                instead(
                    exports,
                    'isPlaintextPreviewableFile',
                    ([fileName], original) =>
                        original(fileName) || isText(fileName),
                ),
            )
        }

        function changeOpener(exports: OpenerModule) {
            cleanup(
                instead(
                    exports,
                    'openPlaintextFilePreview',
                    ([file], original) =>
                        (isOnline(file.url) && openFile(file)) ||
                        original(file),
                ),
            )
        }

        function changeTaps({
            contentHandlers,
        }: {
            contentHandlers: TapHandlers
        }) {
            handlers = contentHandlers
            openLink = contentHandlers.onTapAttachmentLink
            cleanup(
                instead(
                    contentHandlers,
                    'onTapAttachmentLink',
                    ([event], original) => {
                        const { attachmentUrl: url, fileName } =
                            event.nativeEvent?.data ?? {}
                        if (!isOnline(url) || !getSettings().opensOnTap)
                            return original(event)

                        const name = fileName || getFileName(url)
                        return isText(name)
                            ? showFile({ url, fileName: name })
                            : original(event)
                    },
                ),
            )
        }

        function changeMenu(exports: MenuModule) {
            cleanup(
                instead(exports, 'default', (args, original) => {
                    const menu = original(...args)
                    const [{ message }] = args
                    if (!message || !getSettings().isInMenu) return menu

                    const files = getFiles(message).filter(
                        ({ url, filename = '', content_type }) =>
                            isOnline(url) &&
                            (isText(filename) ||
                                canHaveText(filename, content_type)),
                    )
                    if (!files.length) return menu

                    return addToMenu(
                        menu,
                        <MenuItems
                            files={files}
                            key="FILE_CONTENT_PREVIEW"
                            onOpen={({ url = '', filename = '' }) =>
                                showFile({ url, fileName: filename })
                            }
                        />,
                    )
                }),
            )
        }

        cleanup(
            getModuleWithImportedPath(Paths.types, changeTypes),
            getModuleWithImportedPath(Paths.opener, changeOpener),
            getModuleWithImportedPath(Paths.taps, changeTaps),
            getModuleWithImportedPath(Paths.menu, changeMenu),
        )
        addCards({ cleanup, logger }, getSettings, {
            isText,
            open: showFile,
            openInBrowser,
        })
    },
    SettingsComponent: SettingsPage,
})
