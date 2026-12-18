import { getAssetIdByName } from '@veylcord/assets'
import { Image, Pressable } from 'react-native'
import { IconSize } from './icons'
import { useStyles } from './styles'
import { getDrawing, IconPath } from './svg'
import type { PressableProps } from 'react-native'
import type { FileIcon } from './icons'

/** Pictures of Discord that mean about the same. */
const OtherIcons: Record<FileIcon, string> = {
    language: 'TextWithIcon',
    open: 'MaximizeIcon',
    close: 'XSmallIcon',
    more: 'MoreHorizontalIcon',
}

interface IconButtonProps extends PressableProps {
    /** The name of one of Discord's pictures. */
    icon?: string
    /** An icon that the plugin draws itself. */
    fileIcon?: FileIcon
    /** What screen readers say. */
    label: string
    isDisabled?: boolean
}

export default function IconButton({
    icon,
    fileIcon,
    label,
    isDisabled = false,
    ...props
}: IconButtonProps) {
    const styles = useStyles()
    const drawing = fileIcon && getDrawing()
    const name = icon ?? (fileIcon && OtherIcons[fileIcon])

    return (
        <Pressable
            {...props}
            accessibilityLabel={label}
            accessibilityRole="button"
            disabled={isDisabled}
            hitSlop={4}
            style={{ padding: 8, opacity: isDisabled ? 0.4 : 1 }}
        >
            {drawing ? (
                <drawing.Svg
                    height={IconSize}
                    viewBox={`0 0 ${IconSize} ${IconSize}`}
                    width={IconSize}
                >
                    <IconPath
                        color={styles.icon.tintColor as string}
                        name={fileIcon}
                    />
                </drawing.Svg>
            ) : (
                <Image
                    source={getAssetIdByName(name!, 'png')}
                    style={styles.icon}
                />
            )}
        </Pressable>
    )
}
