import {
    getBlockNames,
    getValue,
    getValues,
    removeValue,
    setValue,
} from '../language/edit'
import type { CompiledTheme } from '../language/theme'

const IconsPath = [['icons']]

/** The names of all icons and patterns that have something in the code. */
export const getIconsOf = (code: string): ReadonlySet<string> =>
    new Set([
        ...Object.keys(getValues(code, IconsPath)),
        ...getBlockNames(code, IconsPath).flat(),
    ])

/** Makes `StarIcon { color: #fa0; }` out of `StarIcon: #fa0;`. */
export function toIconBlock(
    code: string,
    name: string,
    theme: CompiledTheme,
): string {
    const short = getValue(code, IconsPath, name)
    if (short === undefined) return code

    const without = removeValue(code, IconsPath, name)
    if (short === 'default') return without
    const isPicture = theme.read(short).value?.type === 'picture'
    return setValue(
        without,
        [...IconsPath, [name]],
        isPicture ? 'image' : 'color',
        short,
    )
}
