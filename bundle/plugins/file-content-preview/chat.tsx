import { getModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { instead } from '@veylcord/patcher'
import { insteadJSX } from '@veylcord/react/jsx-runtime'
import { Fragment } from 'react'
import { openCardMenu } from './CardMenu'
import { PictureDrawer } from './CardPicture'
import { findButton } from './card-layout'
import { createCards } from './cards'
import { choices, getFileKey } from './choices'
import { createCodeBlock } from './code-block'
import { report, tell } from './report'
import { canTrackTouches, getLastTouch, TouchArea } from './touch'
import type { PluginApi } from '@veylcord/plugins/types'
import type { FC, ReactNode } from 'react'
import type { CardFile, Place } from './cards'
import type { FileText } from './code-block'
import type { Picture } from './painter'
import type { Storage } from './settings'

/** Where Discord has the parts of a chat that the plugin changes. */
const Paths = {
    content: 'modules/messages/native/renderer/createMessageContent.tsx',
    rows: 'modules/messages/native/hooks/useRowManager.tsx',
    taps: 'modules/messages/native/handlers/handleMessagesTapImage.tsx',
    chat: 'modules/chat/native/Chat.android.tsx',
}

interface Message {
    id: string
    channel_id: string
    content?: string
}

interface MessageOptions {
    message: Message
    isInlineReplyPreview?: boolean
    renderContentOnly?: boolean
}

/** A file, as Discord gives it to Android. */
interface RowAttachment {
    attachmentType: string
    filename?: string
    url?: string | null
    width?: number
    height?: number
    /** For the button that opens Discord's own preview. */
    textPreviewLabel?: string
    textPreviewHint?: string
    isSpoiler?: boolean
    /** Discord thinks that the user doesn't want to see it. */
    obscure?: boolean
}

interface MessageContent {
    attachments?: RowAttachment[]
}

interface TapOptions {
    tapImageData: {
        /** Of the message. */
        id: string
        type: string
        /** The place of the picture on the screen. */
        layout?: { x: number; y: number; width: number; height: number }
    }
}

interface ChatProps {
    ref?: { current?: unknown }
    children?: ReactNode
}

type UpdateRows = (options: {
    updateMessageIds: Set<string>
    isAnimated: boolean
}) => void

/** A message with more files shows the others as before. */
const MaxFiles = 3

/** How many chats and messages the plugin remembers. */
const MaxChats = 8
const MaxMessages = 500

/** In milliseconds. Pictures that are ready together change the chat once. */
const RedrawDelay = 50

interface CardActions {
    /** If a file has text that the preview can show. */
    isText(fileName: string): boolean
    open(file: CardFile, isChoosing?: boolean): void
    openInBrowser(url: string): void
}

/** A copy of a message that has the text of its files below its own. */
function addText(message: Message, texts: FileText[]): Message {
    const content = [message.content, ...texts.map(createCodeBlock)]
        .filter(Boolean)
        .join('\n')
    // The class of the message has functions that Discord needs
    return Object.create(Object.getPrototypeOf(message), {
        ...Object.getOwnPropertyDescriptors(message),
        content: {
            value: content,
            configurable: true,
            enumerable: true,
            writable: true,
        },
    })
}

/** Pictures and videos, which Android puts next to each other. */
const isMedia = ({ attachmentType }: RowAttachment) =>
    attachmentType === 'image' || attachmentType === 'video'

/**
 * Shows files in chats as computers do, with the start of their text.
 *
 * Android draws the messages, so there's no component to change. It knows
 * pictures, and so the plugin gives it a picture of the file.
 */
export function addCards(
    { cleanup, logger }: Pick<PluginApi, 'cleanup' | 'logger'>,
    getSettings: () => Storage,
    { isText, open, openInBrowser }: CardActions,
) {
    /** The messages that have a picture now. */
    const shown = new Map<
        string,
        { files: CardFile[]; picture: Picture; place: Place }
    >()
    const chats = new Map<string, UpdateRows>()
    const changed = new Map<string, Set<string>>()
    let isPlanned = false

    const logError = (error: unknown) =>
        logger.error('Could not show a file in the chat', error)

    const getNames = (files: CardFile[]) =>
        files.map(({ fileName }) => fileName).join(', ')

    const cards = createCards(getSettings, {
        onReady: redraw,
        onPicture: files =>
            tell({ last: `${getNames(files)}: shown like on computers.` }),
        onError(error, files, hasText) {
            logError(error)
            const reason = error instanceof Error ? error.message : error
            tell({
                last: `${getNames(files)}: ${hasText ? 'shown as a block of code' : 'not shown'}. ${reason}.`,
            })
        },
    })
    /** Discord keeps what it made of a message, as long as it's the same one. */
    const changedMessages = new WeakMap<
        Message,
        { texts: FileText[]; message: Message }
    >()

    /** Makes messages new, after something about their files changed. */
    function redraw(places: Place[]) {
        for (const { channelId, messageId } of places) {
            const ids = changed.get(channelId) ?? new Set()
            changed.set(channelId, ids.add(messageId))
        }
        if (isPlanned) return
        isPlanned = true
        setTimeout(() => {
            isPlanned = false
            for (const [channelId, updateMessageIds] of changed)
                try {
                    chats.get(channelId)?.({
                        updateMessageIds,
                        isAnimated: false,
                    })
                } catch (error) {
                    logError(error)
                }
            changed.clear()
        }, RedrawDelay)
    }

    function addCard(
        options: MessageOptions,
        content: MessageContent,
        createContent: (options: MessageOptions) => MessageContent,
    ): MessageContent {
        const { message, isInlineReplyPreview, renderContentOnly } = options
        const { id: messageId, channel_id: channelId } = message
        shown.delete(messageId)

        const { attachments } = content
        if (
            !getSettings().isInChat ||
            !attachments?.length ||
            isInlineReplyPreview ||
            renderContentOnly ||
            attachments.some(isMedia)
        )
            return content

        const texts = attachments
            .filter(
                ({ url, filename, isSpoiler, obscure }) =>
                    /^https?:/.test(url ?? '') &&
                    !!filename &&
                    isText(filename) &&
                    !isSpoiler &&
                    !obscure,
            )
            .slice(0, MaxFiles)
        if (!texts.length) return content

        const files = texts.map(({ url, filename }) => ({
            url: url!,
            fileName: filename!,
        }))
        const place = { channelId, messageId }
        const card = cards.get(files, place)
        const { picture } = card
        if (!picture) {
            if (!card.texts) return content
            let changed = changedMessages.get(message)
            if (changed?.texts !== card.texts)
                changedMessages.set(
                    message,
                    (changed = {
                        texts: card.texts,
                        message: addText(message, card.texts),
                    }),
                )
            return createContent({ ...options, message: changed.message })
        }

        content.attachments = attachments.flatMap(attachment => {
            if (!texts.includes(attachment)) return [attachment]
            if (attachment !== texts[0]) return []
            return [
                {
                    ...attachment,
                    url: picture.uri,
                    width: picture.width,
                    height: picture.height,
                    attachmentType: 'image',
                    textPreviewLabel: undefined,
                    textPreviewHint: undefined,
                },
            ]
        })
        shown.set(messageId, { files, picture, place })
        if (shown.size > MaxMessages) shown.delete(shown.keys().next().value!)
        return content
    }

    /** @returns If the tap was on a picture of this plugin. */
    function press({ id, type, layout }: TapOptions['tapImageData']) {
        const card = type === 'attachment' ? shown.get(id) : undefined
        if (!card) return false

        const { files, picture } = card
        const touch = getLastTouch()
        let index = 0
        let button = 'open'
        // Discord only tells which picture it was, but not which part of it
        if (touch && layout?.width && layout.height)
            ({ index, button } = findButton(
                picture.layout,
                ((touch.x - layout.x) / layout.width) * picture.layout.width,
                ((touch.y - layout.y) / layout.height) * picture.layout.height,
            ))

        const file = files[index]!
        if (button === 'more')
            openCardMenu({
                ...file,
                onOpen: () => open(file),
                onChooseLanguage: () => open(file, true),
                onOpenInBrowser: () => openInBrowser(file.url),
            })
        else open(file, button === 'language')
        return true
    }

    function changeContent(exports: {
        default(options: MessageOptions): MessageContent
    }) {
        cleanup(
            instead(exports, 'default', ([options], createContent) => {
                const content = createContent(options)
                try {
                    return addCard(options, content, createContent)
                } catch (error) {
                    logError(error)
                    tell({ last: `A problem: ${error}` })
                    return content
                }
            }),
        )
    }

    function changeRows(exports: {
        default(options: { channelId?: string }): { updateRows: UpdateRows }
    }) {
        cleanup(
            instead(exports, 'default', ([options], useRowManager) => {
                const manager = useRowManager(options)
                const { channelId } = options
                if (channelId) {
                    chats.delete(channelId)
                    chats.set(channelId, manager.updateRows)
                    if (chats.size > MaxChats)
                        chats.delete(chats.keys().next().value!)
                }
                return manager
            }),
        )
    }

    function changeTaps(exports: {
        handleMessagesTapImage(options: TapOptions): unknown
    }) {
        cleanup(
            instead(
                exports,
                'handleMessagesTapImage',
                ([options], original) => {
                    try {
                        if (press(options.tapImageData)) return
                    } catch (error) {
                        logError(error)
                    }
                    return original(options)
                },
            ),
        )
    }

    /** Chats that were open before stay as they are, as they would start again. */
    const isNew = new WeakMap<object, boolean>()

    function changeChat({ default: Chat }: { default: FC<ChatProps> }) {
        cleanup(
            insteadJSX(Chat, ([type, props, key], jsx) => {
                const { ref, children } = props
                const drawer = <PictureDrawer painter={cards.painter} />

                const isKnown = !!ref && typeof ref === 'object'
                if (isKnown && !isNew.has(ref)) isNew.set(ref, !ref.current)
                if (!isKnown || !isNew.get(ref))
                    return jsx(
                        type,
                        {
                            ...props,
                            children: (
                                <>
                                    {children}
                                    {drawer}
                                </>
                            ),
                        },
                        key,
                    )

                // Next to the chat, as it draws its own parts in its own way
                const chat = jsx(type, props)
                return (
                    <Fragment key={key}>
                        {canTrackTouches() ? (
                            <TouchArea>{chat}</TouchArea>
                        ) : (
                            chat
                        )}
                        {drawer}
                    </Fragment>
                )
            }),
        )
    }

    /** Waits for a part of Discord, and counts it for the settings page. */
    const change = <T,>(path: string, changeExports: (exports: T) => void) =>
        getModuleWithImportedPath<T>(path, exports => {
            changeExports(exports)
            tell({ parts: report.get().parts + 1 })
        })

    report.set({ parts: 0 })
    cleanup(
        change(Paths.content, changeContent),
        change(Paths.rows, changeRows),
        change(Paths.taps, changeTaps),
        change(Paths.chat, changeChat),
        choices.subscribe(() => {
            const all = choices.get()
            redraw(
                [...shown.values()]
                    .filter(({ files }) =>
                        files.some(({ url }) => getFileKey(url) in all),
                    )
                    .map(({ place }) => place),
            )
        }),
        () => {
            // The old look comes back, as the hooks are gone by then
            redraw([...shown.values()].map(({ place }) => place))
            shown.clear()
        },
    )
}
