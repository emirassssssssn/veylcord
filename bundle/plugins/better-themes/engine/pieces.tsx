import { createElement, memo, useMemo } from 'react'
import { Image, StyleSheet } from 'react-native'
import { useRevision } from './changes'
import type { ComponentType, ReactNode } from 'react'
import type { ImageStyle, StyleProp } from 'react-native'
import type { ChatRule } from '../language/theme'
import type { IconEngine, IconLook } from './icons'

/**
 * Components that stand around one of Discord's.
 *
 * All of them create Discord's component with `createElement`, so hooks for JSX of other plugins
 * see it only once. Without a theme, each gives Discord's component exactly what it got.
 */

interface ImageProps {
    /** A number for pictures that are part of Discord. */
    source?: unknown
    style?: StyleProp<ImageStyle>
    tintColor?: unknown
    color?: unknown
}

const toStyle = (
    { tintColor, transform, opacity }: IconLook,
    own: ImageStyle,
): ImageStyle => {
    const style: ImageStyle = {}
    if (tintColor !== undefined) style.tintColor = tintColor ?? undefined
    if (opacity !== undefined) style.opacity = opacity
    if (transform)
        style.transform = [
            ...(Array.isArray(own.transform) ? own.transform : []),
            ...transform,
        ] as ImageStyle['transform']
    return style
}

/** Draws the pictures of Discord the way a theme wants them. */
export function createImagePiece<P extends ImageProps>(
    Original: ComponentType<P>,
    icons: IconEngine,
): ComponentType<P> {
    const Piece = memo(function BetterThemesImage(props: P) {
        useRevision()
        const { source } = props
        if (typeof source !== 'number') return createElement(Original, props)

        const own = StyleSheet.flatten(props.style) ?? {}
        const look = icons.getLook(
            source,
            own.tintColor ?? props.tintColor ?? props.color,
        )
        if (!look) return createElement(Original, props)

        const next: P = { ...props, style: [props.style, toStyle(look, own)] }
        if (look.tintColor !== undefined && props.tintColor)
            next.tintColor = look.tintColor ?? undefined
        return createElement(Original, next)
    })

    // Discord keeps some constants on its components
    for (const [key, value] of Object.entries(Original))
        if (!(key in Piece)) Object.assign(Piece, { [key]: value })
    return Piece as unknown as ComponentType<P>
}

/** Puts a picture behind the messages. */
export function createChatPiece<P extends { children?: ReactNode }>(
    Original: ComponentType<P>,
    getChat: () => ChatRule | undefined,
): ComponentType<P> {
    return function BetterThemesChat(props: P) {
        useRevision()
        const chat = getChat()
        return createElement(
            Original,
            props,
            // Always two children, so a change of the theme doesn't make a new chat
            chat?.image ? (
                <Image
                    accessibilityElementsHidden
                    blurRadius={chat.blur}
                    fadeDuration={0}
                    importantForAccessibility="no-hide-descendants"
                    key="background"
                    resizeMode={chat.fit ?? 'cover'}
                    source={{ uri: chat.image }}
                    style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                    }}
                />
            ) : null,
            props.children,
        )
    }
}

interface RootProps {
    enabledExperiments?: string[]
    gradient?: unknown
    primaryColor?: unknown
    secondaryColor?: unknown
}

/**
 * Discord keeps the styles that it made for a theme context, and makes new ones for a context it doesn't know.
 * An experiment that nobody has makes the context a new one, so a change shows up without a restart.
 */
export function createRootPiece<P extends RootProps>(
    Original: ComponentType<P>,
    getState: () => { isShown: boolean; hasColors: boolean },
): ComponentType<P> {
    return function BetterThemesRoot(props: P) {
        const revision = useRevision()
        const { isShown, hasColors } = getState()
        const { enabledExperiments } = props

        const experiments = useMemo(
            () => [...(enabledExperiments ?? []), `better-themes-${revision}`],
            [enabledExperiments, revision],
        )
        if (!isShown) return createElement(Original, props)

        const next: P = { ...props, enabledExperiments: experiments }
        // A gradient that was chosen in Discord would lie over the colors
        if (hasColors)
            for (const key of [
                'gradient',
                'primaryColor',
                'secondaryColor',
            ] as const)
                if (next[key] != null) next[key] = null as P[typeof key]
        return createElement(Original, next)
    }
}
