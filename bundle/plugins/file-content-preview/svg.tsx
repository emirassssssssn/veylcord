import { lookupModule } from '@veylcord/modules/finders'
import { withProps } from '@veylcord/modules/finders/filters'
import { Icons } from './icons'
import type { ComponentType, ReactNode, Ref } from 'react'
import type { FileIcon } from './icons'

/** Discord's library for drawings, with what this plugin uses of it. */
export interface Drawing {
    Svg: ComponentType<{
        ref?: Ref<SvgHandle>
        width: number
        height: number
        viewBox: string
        children?: ReactNode
    }>
    Path: ComponentType<{
        d: string
        fill?: string
        stroke?: string
        strokeWidth?: number
        strokeLinecap?: 'round'
        strokeLinejoin?: 'round'
        transform?: string
    }>
    Rect: ComponentType<{
        x: number
        y: number
        width: number
        height: number
        rx?: number
        fill?: string
        stroke?: string
        strokeWidth?: number
    }>
    Text: ComponentType<{
        x?: number
        y?: number
        fill?: string
        fontFamily?: string
        fontSize?: number
        children?: ReactNode
    }>
    TSpan: ComponentType<{
        x: number
        y: number
        fill?: string
        children?: ReactNode
    }>
}

export interface SvgHandle {
    /** Gives the drawing as a picture. It has to be on the screen for that. */
    toDataURL(
        callback: (png: string) => void,
        size: { width: number; height: number },
    ): void
}

let drawing: Drawing | undefined

export const getDrawing = () =>
    (drawing ??= lookupModule(
        withProps<Drawing>('Svg', 'Path', 'Rect', 'Text', 'TSpan'),
    )[0])

/** The path of an icon. This is also a part of the pictures in chats. */
export function IconPath({
    name,
    color,
    transform,
}: {
    name: FileIcon
    color: string
    transform?: string
}) {
    const { Path } = getDrawing()!
    return (
        <Path
            d={Icons[name]}
            fill="none"
            stroke={color}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={name === 'more' ? 4 : 2}
            transform={transform}
        />
    )
}
