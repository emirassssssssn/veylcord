import { createElement, memo, useEffect, useMemo } from 'react'
import { WithMarker } from './Bar'
import { parts } from './discord'
import { DefaultSettings } from './settings'
import type { ViewStyle } from 'react-native'
import type { ButtonLook } from './discord'
import type { Settings } from './settings'

function getButtonLook({ colors, sizes }: Settings): ButtonLook {
    const button: ViewStyle = {}
    if (colors.buttonBackground) button.backgroundColor = colors.buttonBackground
    if (sizes.buttonRadius !== undefined)
        button.borderRadius = sizes.buttonRadius

    const look: ButtonLook = {}
    if (Object.keys(button).length) look.button = button
    if (sizes.sendRadius !== undefined)
        look.send = { borderRadius: sizes.sendRadius }
    return look
}

/**
 * Discord's chat bar with the settings of this plugin around it.
 *
 * @param useSettings The settings, or `null` after the user switched the plugin off.
 * @param onRender Called before the parts inside render for the first time.
 * @param onMount Called for each chat bar. The returned function is called when it is gone.
 */
export function createChatInput(
    useSettings: () => Settings | null,
    onRender: () => void,
    onMount: () => () => void,
) {
    return memo(function BetterChatboxInput(props: object) {
        onRender()
        useEffect(onMount, [])

        const settings = useSettings()
        const marker = useMemo(
            () => settings && parts.engine?.getMarkers(settings).bar,
            [settings],
        )
        const look = useMemo(
            () => (settings ? getButtonLook(settings) : {}),
            [settings],
        )

        const chatInput = createElement(parts.ChatInput!, props)

        return (
            <parts.Guard fallback={chatInput} resetKey={settings}>
                <WithMarker marker={marker ?? undefined}>
                    <parts.Settings.Provider value={settings ?? DefaultSettings}>
                        <parts.Look.Provider value={look}>
                            {chatInput}
                        </parts.Look.Provider>
                    </parts.Settings.Provider>
                </WithMarker>
            </parts.Guard>
        )
    })
}
