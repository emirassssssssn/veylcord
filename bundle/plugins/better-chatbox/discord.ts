import type { ComponentType, Context, ReactElement, ReactNode, Ref } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import type { Side } from './layout'
import type { LookEngine, SizeContext } from './look'
import type { Settings } from './settings'

/** The parts of Discord's chat bar, with what this plugin uses of their props. */

export interface Channel {
    id: string
}

/** The commands of the text box. */
export interface TextBox {
    getText(): string
    setText(text: string): void
    insertText(text: string, start?: null, hasSpace?: boolean): void
    openSystemKeyboard(): void
    dismissKeyboard(): void
}

export type TextBoxRef = { readonly current: TextBox | null }

export interface ActionsProps {
    ref?: Ref<unknown>
    channel: Channel
    onPressAction(event: object, type: number): void
    onPollsPress(): void
    onAttachPress(): void
    canUpload: boolean
    canStartThreads: boolean
    canPostPolls: boolean
    isAppLauncherEnabled: boolean
}

/** Discord tells the buttons when the user starts to write, and when the text is gone. */
export interface SideHandle {
    onDismissActions(isFocused?: boolean): void
    onShowActions(isFocused?: boolean): void
}

export interface RightActionsProps {
    ref?: Ref<SideHandle>
    shouldShowGiftButton: boolean
    suggestedExpressions?: unknown
    onPressExpression(context?: { type: string }): void
}

export interface SendButtonProps {
    canSendVoiceMessage: boolean
}

export interface ButtonProps {
    accessibilityLabel?: string
    IconComponent: ComponentType<{ style?: any }>
    disabled?: boolean
    onPress?(): void
    style?: StyleProp<ViewStyle>
}

export interface ContainerProps {
    children?: ReactNode
}

/** What the bar draws itself instead of the place where Discord has it. */
export interface Piece {
    id: string
    home: Side
    element: ReactElement
    actions?: ActionsProps
    rightActions?: RightActionsProps
}

/** Where a button of Discord or of another plugin is drawn. */
export interface Place {
    side: Side
    /** Only there if the bar draws the buttons itself. */
    publish?(key: object, pieces: Piece[] | null): void
    setTyping(isTyping: boolean): void
    remember(id: string, label: string, side: Side): void
}

export interface ThemeContextValue extends SizeContext {
    theme?: string
}

export interface ButtonLook {
    button?: ViewStyle
    send?: ViewStyle
}

export interface Parts {
    // Components of Discord. Missing until Discord loaded them
    ChatInput?: ComponentType<any>
    Container?: ComponentType<ContainerProps>
    Actions?: ComponentType<ActionsProps>
    RightActions?: ComponentType<RightActionsProps>
    SendButton?: ComponentType<SendButtonProps>
    EmojiButton?: ComponentType<{ style?: StyleProp<ViewStyle> }>
    Button?: ComponentType<ButtonProps>
    ThemeContext?: Context<ThemeContextValue | null>
    ThemeContextProvider?: ComponentType<{
        enabledExperiments?: readonly string[] | null
        children?: ReactNode
    }>

    /** {@link Button} with the look of the settings. */
    ButtonPiece: ComponentType<ButtonProps>
    /** Calls back once there is a {@link Button}, which can be right now. */
    whenButtonLoads(callback: () => void): () => void

    engine?: LookEngine
    remember(id: string, label: string, side: Side): void

    /** The settings, or `null` outside of a bar that this plugin takes care of. */
    Settings: Context<Settings | null>
    Place: Context<Place | null>
    Look: Context<ButtonLook>
    /** Set around a copy of Discord's right side that should only show the gift. */
    GiftOnly: Context<boolean>
    Guard: ComponentType<{
        children: ReactNode
        fallback: ReactNode
        resetKey: unknown
    }>
}

/**
 * Everything that the components need.
 * Filled when the plugin starts, as neither React nor Discord's parts exist before.
 */
export const parts = {} as Parts
