import { Tokens } from '@veylcord/discord/common/tokens'
import { Design } from '@veylcord/discord/design'
import { Image, View } from 'react-native'
import { WithMarker } from './Bar'
import { getSideButtons } from './buttons'
import { parts } from './discord'
import { getIcon } from './icons'
import type { ViewStyle } from 'react-native'
import type { Settings } from './settings'

/** The same sizes and colors that Discord uses for its bar. */
const createPreviewStyles = () => {
    const { colors, modules, radii } = Tokens.default
    const sizes = modules.mobile
    return Design.createStyles({
        around: {
            paddingHorizontal: sizes.CHAT_INPUT_CONTAINER_HORIZONTAL_PADDING,
        },
        box: {
            flexDirection: 'row',
            alignItems: 'center',
            overflow: 'hidden',
            gap: sizes.CHAT_INPUT_FLOATING_CONTENT_GAP,
            paddingHorizontal:
                sizes.CHAT_INPUT_FLOATING_CONTENT_PADDING_HORIZONTAL,
            paddingVertical: sizes.CHAT_INPUT_FLOATING_CONTENT_PADDING_VERTICAL,
            borderRadius: sizes.CHAT_INPUT_FLOATING_BORDER_RADIUS,
            borderWidth: sizes.CHAT_INPUT_FLOATING_ACCESSORY_BORDER_WIDTH,
            borderColor: colors.MOBILE_CHATINPUT_BORDER_DEFAULT,
            backgroundColor: colors.MOBILE_CHATINPUT_BACKGROUND_DEFAULT,
        },
        side: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: sizes.CHAT_INPUT_ACTION_BUTTON_GAP,
        },
        button: {
            width: sizes.CHAT_INPUT_ACTION_BUTTON_SIZE,
            height: sizes.CHAT_INPUT_ACTION_BUTTON_SIZE,
            borderRadius: radii.sm,
            alignItems: 'center',
            justifyContent: 'center',
        },
        icon: {
            width: sizes.CHAT_INPUT_ACTION_ICON_PIXEL_SIZE,
            height: sizes.CHAT_INPUT_ACTION_ICON_PIXEL_SIZE,
            tintColor: colors.CHAT_INPUT_ACTION_BUTTON_ICON_DEFAULT_TINT,
        },
        send: {
            width: sizes.CHAT_INPUT_SEND_BUTTON_WIDTH,
            height: sizes.CHAT_INPUT_SEND_BUTTON_HEIGHT,
            borderRadius: radii.sm,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.CHAT_INPUT_SEND_BUTTON_ACTIVE_BACKGROUND,
        },
        sendIcon: { tintColor: colors.CHAT_INPUT_SEND_BUTTON_ICON_ACTIVE_TINT },
        placeholder: { color: colors.TEXT_MUTED },
    })
}

let usePreviewStyles: ReturnType<typeof createPreviewStyles> | undefined

/** A picture of the chat bar with the settings, drawn with Discord's own sizes and colors. */
export default function Preview({ settings }: { settings: Settings }) {
    return (
        <WithMarker marker={parts.engine?.getMarkers(settings).bar}>
            <PreviewBar settings={settings} />
        </WithMarker>
    )
}

function PreviewBar({ settings }: { settings: Settings }) {
    usePreviewStyles ??= createPreviewStyles()
    const styles = usePreviewStyles()
    const { colors, placeholder, sizes } = settings

    const button: ViewStyle = { backgroundColor: colors.buttonBackground }
    if (sizes.buttonRadius !== undefined)
        button.borderRadius = sizes.buttonRadius
    const send: ViewStyle = {}
    if (sizes.sendRadius !== undefined) send.borderRadius = sizes.sendRadius

    const draw = (side: 'left' | 'right') => {
        const buttons = getSideButtons(settings, side)
        return buttons.length > 0 ? (
            <View style={styles.side}>
                {buttons.map(({ icon, id }) => (
                    <View key={id} style={[styles.button, button]}>
                        <Image
                            fadeDuration={0}
                            source={getIcon(icon)}
                            style={styles.icon}
                        />
                    </View>
                ))}
            </View>
        ) : null
    }

    const text = placeholder.replaceAll('{default}', 'Message #general')

    return (
        <View accessibilityElementsHidden style={styles.around}>
            <View style={styles.box}>
                {draw('left')}
                <Design.Text
                    lineClamp={1}
                    style={[
                        styles.placeholder,
                        { flex: 1 },
                        colors.placeholder
                            ? { color: colors.placeholder }
                            : undefined,
                    ]}
                    variant="text-md/medium"
                >
                    {text || 'Message #general'}
                </Design.Text>
                {draw('right')}
                <View style={[styles.send, send]}>
                    <Image
                        fadeDuration={0}
                        source={getIcon('SendMessageIcon')}
                        style={[styles.icon, styles.sendIcon]}
                    />
                </View>
            </View>
        </View>
    )
}
