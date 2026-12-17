import { isPattern, matches } from '../language/match'
import { findRules, getLayeredIcon } from '../language/theme'
import type { Hex } from '../language/color'
import type { Picture } from '../language/evaluate'
import type { IconRule } from '../language/theme'

/** A picture that React Native can show. */
export interface ImageSource {
    uri: string
    width?: number
    height?: number
    scale?: number
}

/** What this needs from Veylcord and React Native. */
export interface AssetTools {
    /** Calls back for each picture of Discord once it exists. */
    onAnyAssetRegistered(
        callback: (asset: { name: string; type: string }) => void,
    ): () => void
    getAssetId(name: string): number | undefined
    getAssetName(id: number): string | undefined
    /** Works only after React Native is there. */
    resolve(id: number): ImageSource | undefined
    addOverride(name: string, source: ImageSource): void
    removeOverride(name: string): void
}

/** How an icon is drawn, apart from its picture. */
export interface IconLook {
    /** `null` takes the color away. */
    tintColor?: Hex | null
    opacity?: number
    transform?: object[]
}

export interface IconEngine {
    show(rules: readonly IconRule[]): void
    /** From now on, icons can get another picture. */
    start(): void
    getLook(id: number, color: unknown): IconLook | undefined
}

/**
 * @param canLoad Whether the user allows the site of a picture.
 */
export function createIconEngine(
    tools: AssetTools,
    canLoad: (url: string) => boolean,
): IconEngine {
    let rules: readonly IconRule[] = []
    /** Those that replace more than one picture. Most themes have none. */
    let imagePatterns: readonly IconRule[] = []
    let isStarted = false

    const names = new Set<string>()
    const overrides = new Map<string, ImageSource>()
    const looks = new Map<string, (color: unknown) => IconLook | undefined>()

    tools.onAnyAssetRegistered(({ name }) => {
        if (names.has(name)) return
        names.add(name)
        if (!isStarted || !imagePatterns.length) return
        if (findIconRules(imagePatterns, name).length) override(name)
    })

    /** The picture of an icon as Discord has it. */
    function resolveOriginal(name: string): ImageSource | undefined {
        const id = tools.getAssetId(name)
        if (id === undefined) return

        const override = overrides.get(name)
        if (override) tools.removeOverride(name)
        try {
            return tools.resolve(id)
        } finally {
            if (override) tools.addOverride(name, override)
        }
    }

    function resolvePicture(picture: Picture): ImageSource | undefined {
        if ('icon' in picture) return resolveOriginal(picture.icon)
        return canLoad(picture.url) ? { uri: picture.url } : undefined
    }

    function override(name: string) {
        const image = findIconRules(rules, name)
            .filter(rule => rule.image)
            .at(-1)
            ?.image?.(undefined)
        const source = image && resolvePicture(image)
        if (!source) return
        overrides.set(name, source)
        tools.addOverride(name, source)
    }

    function update() {
        for (const name of overrides.keys()) tools.removeOverride(name)
        overrides.clear()
        looks.clear()

        const images = rules.filter(rule => rule.image)
        imagePatterns = images.filter(rule => isPattern(rule.pattern))
        if (!isStarted) return

        const changed = new Set(
            images
                .filter(rule => !isPattern(rule.pattern))
                .flatMap(({ pattern }) => [pattern, `${pattern}-primary`]),
        )
        if (imagePatterns.length)
            for (const name of names)
                if (findIconRules(imagePatterns, name).length) changed.add(name)
        for (const name of changed) override(name)
    }

    return {
        show(next) {
            rules = next
            update()
        },

        start() {
            if (isStarted) return
            isStarted = true
            if (rules.length) update()
        },

        getLook(id, color) {
            if (!rules.length) return
            const name = tools.getAssetName(id)
            if (name === undefined) return

            let getLook = looks.get(name)
            if (!getLook) {
                getLook = createLook(findIconRules(rules, name))
                looks.set(name, getLook)
            }
            return getLook(color)
        },
    }
}

/** The rules for a picture. The layers of an icon move along with the icon. */
export function findIconRules(
    rules: readonly IconRule[],
    name: string,
): IconRule[] {
    const icon = getLayeredIcon(name)
    if (!icon) return findRules(rules, name)

    const ofIcon = findRules(rules, icon).map(rule => {
        if (name.endsWith('-primary')) return rule
        // In the same color, the layers would be a single blob
        const { color: _, image, ...others } = rule
        // Another picture takes the place of all layers
        return image?.(undefined) ? { ...others, hidden: () => true } : others
    })
    const ofLayer = findRules(rules, name).filter(
        rule => !matches(rule.pattern, icon),
    )
    return [...ofIcon, ...ofLayer]
}

/** Puts the rules for one icon together. */
export function createLook(rules: IconRule[]) {
    const merged: Partial<IconRule> = Object.assign({}, ...rules)
    const { scale, rotate, opacity, flip, hidden } = merged

    const transform: object[] = []
    const size = scale?.(1)
    if (size !== undefined) transform.push({ scale: size })
    const angle = rotate?.(0)
    if (angle !== undefined) transform.push({ rotate: `${angle}deg` })
    if (flip?.(undefined)) transform.push({ scaleX: -1 })

    const look: IconLook = {}
    if (transform.length) look.transform = transform
    const visible = hidden?.(undefined) ? 0 : opacity?.(1)
    if (visible !== undefined) look.opacity = visible

    const colorRule = rules.filter(rule => rule.color).at(-1)
    const hasLook = Object.keys(look).length > 0

    return (own: unknown): IconLook | undefined => {
        // A pattern doesn't paint over pictures that have their own colors,
        // and not over the see-through layers of others
        const canColor =
            (own && own !== 'transparent') ||
            (colorRule && !isPattern(colorRule.pattern))
        const color = canColor ? colorRule?.color?.(own) : undefined
        if (color === undefined) return hasLook ? look : undefined
        return { ...look, tintColor: color === 'none' ? null : color }
    }
}
