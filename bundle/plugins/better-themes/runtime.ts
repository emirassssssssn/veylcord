import {
    addAssetOverride,
    AssetsRegistry,
    getAssetIdByName,
    onAnyAssetRegistered,
    removeAssetOverride,
} from '@veylcord/assets'
import { getStore } from '@veylcord/discord/flux'
import { getModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { onModuleFinishedImporting } from '@veylcord/discord/utils/modules/metro/subscriptions'
import { getModules, lookupModules } from '@veylcord/modules/finders'
import { withProps } from '@veylcord/modules/finders/filters'
import {
    onAnyModuleFirstRequired,
    onAnyModuleInitialized,
} from '@veylcord/modules/metro/subscriptions'
import { isModuleInitialized } from '@veylcord/modules/metro/utils'
import { callNativeMethod } from '@veylcord/modules/native'
import {
    existsSync,
    getConstants,
    readFileSync,
} from '@veylcord/modules/native/fs'
import { AppState, Image } from 'react-native'
import { compileSaved } from './compiled'
import { announceChange, getRevision } from './engine/changes'
import { createColorEngine, getBase } from './engine/colors'
import { createIconEngine } from './engine/icons'
import {
    createChatPiece,
    createImagePiece,
    createRootPiece,
} from './engine/pieces'
import { createSizeEngine } from './engine/sizes'
import { createStyleEngine } from './engine/styles'
import { createTextEngine } from './engine/text'
import { setAlpha } from './language/color'
import { getHost } from './language/evaluate'
import { Bases } from './language/palette'
import {
    getActiveTheme,
    getLibrary,
    loadLibrary,
    onLibraryChange,
    updateLibrary,
} from './library'
import { beginStart, finishStart } from './start-guard'
import type { ColorEngine, DiscordColors } from './engine/colors'
import type { IconEngine } from './engine/icons'
import type { SizeEngine, SizeTokens } from './engine/sizes'
import type { Mark, StyleModule } from './engine/styles'
import type { TextStyles } from './engine/text'
import type { Base, ColorTables } from './language/palette'
import type { CompiledTheme, StyleRule } from './language/theme'
import type { SavedTheme } from './library'

/**
 * Connects the engines to Discord.
 *
 * Has to run before any module of Discord, as many of them read their styles once.
 * The connections stay until Discord closes, and do nothing while no theme is on.
 */

type LogError = (error: unknown) => void

/** After the themes of Veylcord, which send their own colors at 5 seconds. */
const NativeColorsDelay = 5250
const StartedDelay = 8000
/** After a change, Discord gets new colors before the other parts of the app. */
const ChangeDelay = 400
/** The page with the change comes first, as Discord draws everything again for it. */
const RefreshDelay = 100

const NoColors: ColorTables = { raw: {}, semantic: {} }
/** For the pages, while this isn't connected. */
let looseTables: ColorTables | undefined

const ChatPath = 'modules/chat/native/ChatView.tsx'

interface ThemeStore {
    theme: string
    emitChange(): void
    addChangeListener(listener: () => void): void
}

let isLoaded = false
let isConnected = false
/** Whether the plugin is on. */
let isActive = false
let logError: LogError = () => {}

let colors: ColorEngine | undefined
let sizes: SizeEngine | undefined
let icons: IconEngine | undefined
const styles = createStyleEngine(getRevision)
const text = createTextEngine()

let themeStore: ThemeStore | undefined
/** What Discord's setting says, whatever this plugin does. */
let getDiscordTheme: (() => string) | undefined
let isEmitting = false
/** What Discord knows about the theme. */
let announcedTheme: string | undefined

/** What is on the screen now, and what it was made from. */
let shown: CompiledTheme | null = null
let shownFrom: SavedTheme | undefined
let shownBase: Base | undefined

let isStarted = false
let hasNativeColors = false
let nativeTimer: ReturnType<typeof setTimeout> | undefined
let refreshTimer: ReturnType<typeof setTimeout> | undefined
let stopWatchingStart: (() => void) | undefined
let stopListening: (() => void) | undefined

/// STATE FOR THE PAGES

/** Without this, themes only work after the next start of Discord. */
export const isRuntimeConnected = () => isConnected
export const getShownTheme = () => shown
export const getColorTables = (): ColorTables =>
    colors?.getTables() ?? (looseTables ??= lookupColors() ?? NoColors)
export const getSizes = () => sizes
export const getTextStyles = () => text.getDiscordStyles()
export const getPartPaths = () => styles.getPaths()
export const getPartStyles = (path: string) => styles.getDiscordStyles(path)
export const getMark = () => styles.getMark()

export function setMark(mark: Mark | null) {
    styles.mark(mark)
    announce()
}

/** The theme of Discord that a theme without a base follows. */
export const getCurrentBase = (): Base =>
    getBase(getDiscordTheme?.()) ?? getBase(getLibrary().base) ?? 'dark'

/// SHOWING A THEME

const canLoad = (url: string) => {
    const host = getHost(url)
    return host === undefined || !!shownFrom?.hosts.includes(host)
}

/** What is behind the messages, if there is a picture. */
const getChat = () =>
    shown?.chat.image && canLoad(shown.chat.image) ? shown.chat : undefined

/** The chat is see-through as far as the picture behind it should be visible. */
function createChatRule({ chat }: CompiledTheme): StyleRule[] {
    if (!chat.image || !canLoad(chat.image)) return []
    const { dim = 0.5 } = chat
    return [
        {
            path: ChatPath,
            key: 'chat',
            prop: 'backgroundColor',
            canAdd: true,
            change: own =>
                typeof own === 'string' && /^#[\da-f]{6}/i.test(own)
                    ? setAlpha(own.toLowerCase(), dim)
                    : setAlpha('#000000', dim),
        },
    ]
}

function applyTheme(theme: CompiledTheme | null) {
    colors?.show(theme)
    sizes?.show(theme?.sizes ?? [])
    text.show(theme?.text ?? null)
    icons?.show(theme?.icons ?? [])
    styles.show(
        theme && { ...theme, styles: [...createChatRule(theme), ...theme.styles] },
    )
    shown = theme
}

/** Tells everything in Discord that the look changed. */
function announce() {
    announceChange()
    if (!themeStore || themeStore.theme === announcedTheme) return
    announcedTheme = themeStore.theme
    isEmitting = true
    try {
        themeStore.emitChange()
    } finally {
        isEmitting = false
    }
}

/** Shows what the user chose, if it isn't on the screen already. */
function refresh(isForced = false) {
    if (!colors) return

    const saved = isActive ? getActiveTheme() : undefined
    const base = getCurrentBase()
    const hasNewBase = base !== shownBase && !shown?.info.base
    if (!isForced && saved === shownFrom && !(saved && hasNewBase)) return

    shownFrom = saved
    shownBase = base
    try {
        applyTheme(
            saved ? compileSaved(saved, colors.getTables(), base) : null,
        )
    } catch (e) {
        logError(e)
        applyTheme(null)
    }
    announce()
    if (isStarted) sendNativeColorsSoon(ChangeDelay)
}

/** For changes that can come one after the other. */
function refreshSoon() {
    clearTimeout(refreshTimer)
    refreshTimer = setTimeout(() => attempt(refresh), RefreshDelay)
}

function onThemeStoreChange() {
    if (isEmitting) return
    const isChanged = colors?.refresh() ?? false
    refresh(isChanged && shown !== null)

    const base = getDiscordTheme?.()
    if (isActive && base && base !== getLibrary().base)
        updateLibrary({ base }).catch(logError)
}

/// THE PARTS OF THE APP THAT AREN'T JAVASCRIPT

function sendNativeColorsSoon(delay: number) {
    clearTimeout(nativeTimer)
    nativeTimer = setTimeout(() => {
        sendNativeColors().catch(logError)
    }, delay)
}

async function sendNativeColors() {
    if (!colors) return

    const hasColors = hasOwnColors() || getChat() !== undefined
    // Without colors of this plugin, Veylcord already sent the right ones
    if (!hasColors && !hasNativeColors) return
    hasNativeColors = hasColors

    const veylcordTheme = getVeylcordTheme()
    const values = colors.getNativeColors(veylcordTheme !== undefined)
    // The list of messages would lie over the picture behind them
    if (getChat())
        for (const theme of Object.values(Bases))
            (values.semantic[theme] ??= {}).CHANNEL_BACKGROUND_DEFAULT =
                '#00000000'

    const selection =
        hasColors || veylcordTheme
            ? JSON.stringify({
                  plugin: 'veylcord',
                  group: 'themes',
                  theme: hasColors ? 'better-themes' : veylcordTheme,
                  values,
              })
            : null
    await (callNativeMethod as (name: string, args: unknown[]) => unknown)(
        'veylcord.themes.setColors',
        [selection],
    )
}

const hasOwnColors = () =>
    shown !== null &&
    Object.keys(shown.semantic).length + Object.keys(shown.raw).length > 0

/** The theme that is chosen in the settings of Veylcord, below the one of this plugin. */
function getVeylcordTheme(): string | undefined {
    try {
        const path = `${getConstants().files}/veylcord/themes.json`
        if (!existsSync(path)) return
        const { active } = JSON.parse(readFileSync(path))
        return typeof active === 'string' ? active : undefined
    } catch {
        return
    }
}

/// CONNECTIONS

const withTokens = () =>
    withProps<{
        RawColor: DiscordColors['raw']
        SemanticColor: DiscordColors['semantic']
        default: { modules: SizeTokens }
    }>('RawColor', 'SemanticColor')

function lookupColors(): ColorTables | undefined {
    for (const [{ RawColor, SemanticColor }] of lookupModules(withTokens()))
        return { raw: RawColor, semantic: SemanticColor }
}

function lookupExperiments(): DiscordColors['experiments'] {
    const filter = withProps<{
        _private?: { SemanticColorExperiments?: DiscordColors['experiments'] }
    }>('_private')
    for (const [exports] of lookupModules(filter)) {
        const table = exports._private?.SemanticColorExperiments
        if (table) return table
    }
}

/** One part of Discord that looks different shouldn't stop the others. */
function attempt(action: () => void) {
    try {
        action()
    } catch (e) {
        logError(e)
    }
}

function connectColors() {
    // ../discord_common/js/packages/tokens/native.tsx
    getModules(
        withTokens(),
        ({ RawColor, SemanticColor, default: tokens }) =>
            attempt(() => {
                colors = createColorEngine({
                    raw: RawColor,
                    semantic: SemanticColor,
                    experiments: lookupExperiments(),
                })
                attempt(() => {
                    sizes = createSizeEngine(tokens.modules)
                })
                refresh()
            }),
        { max: 1 },
    )

    getStore<ThemeStore>('ThemeStore', store =>
        attempt(() => {
            const prototype = Object.getPrototypeOf(store)
            const descriptor = Object.getOwnPropertyDescriptor(
                prototype,
                'theme',
            )
            const getTheme = descriptor?.get
            if (!getTheme || !descriptor.configurable)
                throw new Error('ThemeStore has no theme that can be changed')

            getDiscordTheme = () => getTheme.call(store)
            Object.defineProperty(prototype, 'theme', {
                ...descriptor,
                get() {
                    const base = shown?.info.base
                    return base ? Bases[base] : getTheme.call(this)
                },
            })
            themeStore = store as unknown as ThemeStore
            announcedTheme = themeStore.theme
            themeStore.addChangeListener(onThemeStoreChange)
        }),
    )

    // design/components/ThemeContextProvider/native/RootThemeContextProvider.native.tsx
    getModules(
        withProps<{
            RootThemeContextProvider: Parameters<typeof createRootPiece>[0]
            DisableCustomTheme: unknown
        }>('RootThemeContextProvider', 'DisableCustomTheme'),
        exports => {
            exports.RootThemeContextProvider = createRootPiece(
                exports.RootThemeContextProvider,
                () => ({
                    isShown: shown !== null || styles.getMark() !== null,
                    hasColors: hasOwnColors(),
                }),
            )
        },
        { max: 1 },
    )
}

function connectStyles() {
    onAnyModuleFirstRequired(styles.enterModule)
    onAnyModuleInitialized(styles.leaveModule)
    onModuleFinishedImporting(styles.nameModule)

    getModuleWithImportedPath<StyleModule>(
        'design/components/Styles/native/createStyles.tsx',
        exports => attempt(() => styles.install(exports)),
    )
    getModuleWithImportedPath<{ TextStyleSheet: TextStyles }>(
        'design/components/Text/native/Text.tsx',
        ({ TextStyleSheet }) => attempt(() => text.install(TextStyleSheet)),
    )
    getModuleWithImportedPath<{ default: any }>(
        'modules/chat/native/ChatViewWrapper.tsx',
        exports => {
            exports.default = createChatPiece(exports.default, getChat)
        },
    )
}

function connectIcons() {
    const engine = createIconEngine(
        {
            onAnyAssetRegistered,
            getAssetId: name =>
                getAssetIdByName(name, 'png') ?? getAssetIdByName(name),
            getAssetName: id => AssetsRegistry.getAssetByID(id)?.name,
            resolve: id => Image.resolveAssetSource(id),
            addOverride: addAssetOverride,
            removeOverride: removeAssetOverride,
        },
        canLoad,
    )
    icons = engine

    for (const path of [
        'components_native/common/FastImage.tsx',
        'design/void/Icon/native/Icon.tsx',
    ])
        getModuleWithImportedPath<{ default: any }>(path, exports => {
            exports.default = createImagePiece(exports.default, engine)
        })
}

/// STAGES OF THE PLUGIN

/** Before the first module of Discord, or whenever the user turns the plugin on. */
export function prepare(onError: LogError) {
    logError = onError
    if (!isLoaded) loadLibrary()
    isLoaded = true
    // Too late to connect. The pages of the plugin work, and say that Discord has to restart
    if (!isConnected && isModuleInitialized(0)) return

    const { active } = getLibrary()
    if (active && !isConnected && !beginStart())
        updateLibrary({ active: null, blocked: active }).catch(logError)

    isActive = true
    stopListening = onLibraryChange(refreshSoon)
    if (isConnected) {
        refresh()
        return
    }

    isConnected = true
    attempt(connectIcons)
    attempt(connectStyles)
    attempt(connectColors)
}

/** React Native is there now, and nothing is on the screen yet. */
export function prepareScreen() {
    if (!isActive) return
    attempt(() => icons?.start())
    // Discord knows by now which of its own themes is chosen
    attempt(refresh)
}

export function start() {
    if (!isActive) return
    isStarted = true
    sendNativeColorsSoon(NativeColorsDelay)
    watchStart()
}

/** A user who leaves could do so, and that also means that Discord works. */
function watchStart() {
    const finish = () => {
        stopWatchingStart?.()
        finishStart().catch(logError)
    }
    const timer = setTimeout(finish, StartedDelay)
    const listener = AppState.addEventListener('change', state => {
        if (state === 'background') finish()
    })
    stopWatchingStart = () => {
        clearTimeout(timer)
        listener.remove()
    }
}

/** Gives Discord its own look back. */
export function stop() {
    if (!isActive) return
    isActive = false
    stopListening?.()
    clearTimeout(refreshTimer)
    clearTimeout(nativeTimer)
    stopWatchingStart?.()
    styles.mark(null)
    refresh(true)
    isStarted = false
    finishStart().catch(logError)
}
