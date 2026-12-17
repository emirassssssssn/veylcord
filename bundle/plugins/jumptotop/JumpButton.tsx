import { getAssetIdByName } from '@veylcord/assets'
import { useEffect, useRef, useState } from 'react'
import { Image } from 'react-native'
import { jumpToTop } from './jump'
import type { FC } from 'react'
import type { ImageStyle, StyleProp } from 'react-native'

interface IconProps {
    style?: StyleProp<ImageStyle>
}

/** Discord's button in the chat bar. It gives its icon the size and color. */
export type ChatInputButton = FC<{
    accessibilityLabel: string
    disabled: boolean
    IconComponent: FC<IconProps>
    onPress(): void
}>

/** Discord uses the same icon for going to the top of a forum post. */
function TopIcon({ style }: IconProps) {
    return (
        <Image
            fadeDuration={0}
            source={getAssetIdByName('ArrowLargeUpIcon', 'png')}
            style={style}
        />
    )
}

export default function JumpButton({
    Button,
    channelId,
}: {
    Button: ChatInputButton
    channelId: string
}) {
    const [isLoading, setLoading] = useState(false)
    const isOpen = useRef(true)

    useEffect(() => {
        isOpen.current = true
        return () => {
            isOpen.current = false
        }
    }, [])

    async function jump() {
        setLoading(true)
        await jumpToTop(channelId, () => isOpen.current)
        setLoading(false)
    }

    return (
        <Button
            accessibilityLabel="Jump to the first message"
            disabled={isLoading}
            IconComponent={TopIcon}
            onPress={jump}
        />
    )
}
