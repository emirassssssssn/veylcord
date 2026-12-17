import { getAssetIdByName } from '@veylcord/assets'
import { ToastActionCreators } from '@veylcord/discord/actions'
import { Design } from '@veylcord/discord/design'
import { Image, Pressable, View } from 'react-native'
import { getThemeColor } from './colors'
import {
    describeDevices,
    isCurrentUser,
    Platforms,
    useDevices,
} from './devices'
import { Defaults } from './settings'
import type { PluginApi } from '@veylcord/plugins/types'
import type { ReactElement } from 'react'
import type { ColorValue, StyleProp, ViewStyle } from 'react-native'
import type { Device } from './devices'
import type { Place, Storage } from './settings'

const ToastKey = 'PLATFORM_INDICATORS'

const createIconStyles = () =>
    Design.createStyles({
        online: { tintColor: getThemeColor('online') },
        idle: { tintColor: getThemeColor('idle') },
        dnd: { tintColor: getThemeColor('dnd') },
        plain: { tintColor: getThemeColor('plain') },
    })

let useIconStyles: ReturnType<typeof createIconStyles> | undefined

function Icons({
    devices,
    size,
    withColors,
}: {
    devices: Device[]
    size: number
    withColors: boolean
}) {
    useIconStyles ??= createIconStyles()
    const styles = useIconStyles()

    return devices.map(({ platform, status }) => (
        <Image
            fadeDuration={0}
            key={platform}
            source={getAssetIdByName(Platforms[platform].icon, 'png')}
            style={[
                { width: size, height: size },
                withColors ? styles[status] : styles.plain,
            ]}
        />
    ))
}

const RowStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    columnGap: 2,
} as const

interface PlaceProps {
    /** What Discord shows in this place. */
    element: ReactElement
    jsonStorage: PluginApi<{ jsonStorage: Storage }>['jsonStorage']
    place: Place
    userId: string
}

/** The devices to show, with the settings of the user. */
function useShownDevices({
    jsonStorage,
    place,
    userId,
}: Omit<PlaceProps, 'element'>) {
    const settings = { ...Defaults, ...jsonStorage.use() }
    const devices = useDevices(userId)
    const isShown = settings[place] && (settings.own || !isCurrentUser(userId))
    return {
        devices: isShown ? devices : [],
        withColors: settings.withColors,
    }
}

/** Icons after a name. */
export function NameWithIcons({
    element,
    size,
    style,
    ...props
}: PlaceProps & { size: number; style?: StyleProp<ViewStyle> }) {
    const { devices, withColors } = useShownDevices(props)

    return (
        <>
            {element}
            {devices.length > 0 && (
                <View
                    accessibilityLabel={describeDevices(devices)}
                    accessibilityRole="image"
                    accessible
                    style={[RowStyle, style]}
                >
                    <Icons
                        devices={devices}
                        size={size}
                        withColors={withColors}
                    />
                </View>
            )}
        </>
    )
}

/** The same box that Discord puts around badges. */
const BoxStyle = {
    ...RowStyle,
    alignSelf: 'center',
    minHeight: 24,
    columnGap: 4,
    paddingHorizontal: 7,
    borderRadius: 8,
} as const

/** A box after the badges of a profile. */
export function BadgesWithIcons({
    backgroundColor,
    element,
    ...props
}: PlaceProps & { backgroundColor?: ColorValue }) {
    const { devices, withColors } = useShownDevices(props)
    const text = describeDevices(devices)

    return (
        <>
            {element}
            {devices.length > 0 && (
                <Pressable
                    accessibilityLabel={text}
                    accessibilityRole="button"
                    onPress={() => ToastActionCreators.open(ToastKey, { text })}
                    style={[BoxStyle, { backgroundColor }]}
                >
                    <Icons
                        devices={devices}
                        size={18}
                        withColors={withColors}
                    />
                </Pressable>
            )}
        </>
    )
}
