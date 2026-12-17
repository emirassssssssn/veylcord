import { Tokens } from '@veylcord/discord/common/tokens'
import { getModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { lookupModule, lookupModules } from '@veylcord/modules/finders'
import { withProps } from '@veylcord/modules/finders/filters'
import { instead } from '@veylcord/patcher'
import { beforeJSX } from '@veylcord/react/jsx-runtime'
import { createContext, useSyncExternalStore } from 'react'
import { createBar } from './Bar'
import { createChatInput } from './ChatInput'
import { parts } from './discord'
import { createGuard } from './Guard'
import { createLookEngine } from './look'
import {
    createActionsPiece,
    createButtonPiece,
    createEmojiPiece,
    createRightActionsPiece,
    createSendPiece,
} from './pieces'
import { readSettings } from './settings'
import { updateSettings } from './store'
import type { ComponentType } from 'react'
import type { Parts } from './discord'
import type { Side } from './layout'
import type { TokenTables } from './look'
import type { SeenButton, Settings } from './settings'
import type { Storage } from './store'

const Folder = 'modules/chat_input/native'
const ButtonPath = `${Folder}/action_buttons/ChatInputActionButton.tsx`

/** How long to collect new buttons before they are saved. */
const RememberDelay = 1000

let settings: Settings | null = null
const listeners = new Set<() => void>()

function setSettings(next: Settings | null) {
    settings = next
    for (const listener of [...listeners]) listener()
}

const useSettings = () =>
    useSyncExternalStore(
        listener => {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
        () => settings,
    )

/** What to undo. Empty while the plugin is off and no chat bar of it is left. */
let hooks: (() => void)[] = []
let mounted = 0

/**
 * Whether the parts of the chat bar are replaced.
 *
 * Replacing a part makes React create it again, which would empty the text box of a chat that is already open.
 * So this only starts with a chat bar that is new, and only ends when the last one is gone.
 */
let isArmed = false

function release() {
    if (settings || mounted) return
    for (const undo of hooks) undo()
    hooks = []
    isArmed = false
    parts.engine?.dispose()
    parts.engine = undefined
}

function prepareParts(logError: (error: unknown) => void) {
    parts.Settings = createContext<Settings | null>(null)
    parts.Place = createContext<any>(null)
    parts.Look = createContext({})
    parts.GiftOnly = createContext(false)
    parts.Guard = createGuard(logError)
    parts.ButtonPiece = createButtonPiece()
    parts.whenButtonLoads = callback =>
        getModuleWithImportedPath(ButtonPath, callback)

    const [context] = lookupModule(
        withProps<Pick<Parts, 'ThemeContext'> & { useThemeContext: unknown }>(
            'ThemeContext',
            'useThemeContext',
        ),
    )
    const [provider] = lookupModule(
        withProps<Pick<Parts, 'ThemeContextProvider'>>('ThemeContextProvider'),
    )
    parts.ThemeContext = context?.ThemeContext
    parts.ThemeContextProvider = provider?.ThemeContextProvider
}

function findColorTable(): TokenTables['colors'] {
    const filter = withProps<{
        _private?: { SemanticColorExperiments?: TokenTables['colors'] }
    }>('_private')
    for (const [exports] of lookupModules(filter)) {
        const table = exports._private?.SemanticColorExperiments
        if (table) return table
    }
}

/** Puts {@link Piece} in the place of a component of Discord. */
function swap(
    path: string,
    name: keyof Parts,
    Piece: ComponentType<any>,
    isActive: () => boolean,
) {
    hooks.push(
        getModuleWithImportedPath<{ default: ComponentType<any> }>(
            path,
            ({ default: Component }) => {
                ;(parts as any)[name] = Component
                hooks.push(
                    beforeJSX(Component, ([type, ...others]) => [
                        isActive() ? Piece : type,
                        ...others,
                    ]),
                )
            },
        ),
    )
}

function installHooks(logError: (error: unknown) => void) {
    prepareParts(logError)
    parts.engine = createLookEngine(
        {
            sizes: Tokens.default.modules.mobile,
            raw: Tokens.RawColor,
            colors: findColorTable(),
        },
        instead as Parameters<typeof createLookEngine>[1],
    )

    const ChatInput = createChatInput(
        useSettings,
        () => {
            isArmed = true
        },
        () => {
            mounted++
            return () => {
                mounted--
                release()
            }
        },
    )
    swap(
        `${Folder}/ChatInput.tsx`,
        'ChatInput',
        ChatInput,
        () => settings !== null,
    )

    const pieces: [path: string, name: keyof Parts, ComponentType<any>][] = [
        ['FloatingChatInputContainer.tsx', 'Container', createBar()],
        [
            'action_buttons/ChatInputActions.tsx',
            'Actions',
            createActionsPiece(),
        ],
        [
            'action_buttons/ChatInputRightActions.tsx',
            'RightActions',
            createRightActionsPiece(),
        ],
        [
            'accessories/ChatInputExpressionButton.tsx',
            'EmojiButton',
            createEmojiPiece(),
        ],
        [
            'accessories/ChatInputSendButton.tsx',
            'SendButton',
            createSendPiece(),
        ],
        [
            'action_buttons/ChatInputActionButton.tsx',
            'Button',
            parts.ButtonPiece,
        ],
    ]
    for (const [path, name, Piece] of pieces)
        swap(`${Folder}/${path}`, name, Piece, () => isArmed)
}

/** Changes the chat bar until the returned function is called. */
export function install(storage: Storage, logError: (error: unknown) => void) {
    let isLoaded = false
    const found = new Map<string, SeenButton>()
    let timer: ReturnType<typeof setTimeout> | undefined

    function saveFound() {
        timer = undefined
        const buttons = Object.fromEntries(found)
        found.clear()
        updateSettings(storage, current => ({
            ...current,
            seen: { ...buttons, ...current.seen },
        })).catch(logError)
    }

    parts.remember = (id: string, label: string, side: Side) => {
        if (!settings || settings.seen[id] || found.has(id)) return
        found.set(id, { label, side })
        if (isLoaded) timer ??= setTimeout(saveFound, RememberDelay)
    }

    setSettings(readSettings(storage.cache))
    const unsubscribe = storage.subscribe(() =>
        setSettings(readSettings(storage.cache)),
    )

    storage.get().then(
        saved => {
            if (!settings) return
            isLoaded = true
            setSettings(readSettings(saved))
            if (found.size) timer ??= setTimeout(saveFound, RememberDelay)
        },
        logError,
    )

    // There are still some if the last chat bar from before is open
    if (!hooks.length) installHooks(logError)

    return () => {
        clearTimeout(timer)
        unsubscribe()
        setSettings(null)
        release()
    }
}
