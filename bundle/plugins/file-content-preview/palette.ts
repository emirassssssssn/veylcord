import type { Kind } from './highlighter'

export type Palette = Record<Kind, string>

/** The colors that Discord has for code on computers. */
const Dark: Palette = {
    keyword: '#f87975',
    string: '#58b277',
    comment: '#7f8187',
    number: '#7cc5f0',
    function: '#8398ff',
    type: '#e7b26a',
    property: '#8bc7f5',
}

/** Darker ones, as the others are hard to read on a light background. */
const Light: Palette = {
    keyword: '#c4302b',
    string: '#1f7a3d',
    comment: '#686b73',
    number: '#0b62a8',
    function: '#3d4fd0',
    type: '#8a5600',
    property: '#1a6891',
}

/** @param background A number such as `0xff121214`. */
export function getPalette(background: number) {
    const red = (background >> 16) & 0xff
    const green = (background >> 8) & 0xff
    const blue = background & 0xff
    return red * 0.3 + green * 0.59 + blue * 0.11 > 140 ? Light : Dark
}
