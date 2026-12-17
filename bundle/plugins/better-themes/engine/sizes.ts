import { mergeRules } from '../language/theme'
import type { Change, NumberRule } from '../language/theme'

interface SizeToken {
    resolve(context: object): unknown
}

/** Sizes of Discord by group, such as `mobile` and `button`. */
export type SizeTokens = Record<string, Record<string, SizeToken>>

export interface SizeEngine {
    /** All names, such as `mobile.CHAT_INPUT_MAX_HEIGHT`. */
    names: readonly string[]
    show(rules: readonly NumberRule[]): void
    /** The size that Discord has for the theme context of a component. */
    getDiscordSize(name: string, context: object): number | undefined
}

/**
 * Changes the sizes that Discord's components ask for.
 *
 * Better Chatbox can change the same ones. It starts later, so it wins inside of the chat bar.
 */
export function createSizeEngine(tokens: SizeTokens): SizeEngine {
    const changes = new Map<string, Change<number>>()
    const originals = new Map<string, (context: object) => unknown>()

    for (const [group, sizes] of Object.entries(tokens))
        for (const [key, token] of Object.entries(sizes)) {
            const name = `${group}.${key}`
            const getOwn = token.resolve.bind(token)
            originals.set(name, getOwn)
            token.resolve = context => {
                const own = getOwn(context)
                return typeof own === 'number'
                    ? (changes.get(name)?.(own) ?? own)
                    : own
            }
        }

    return {
        names: [...originals.keys()].sort(),

        show(rules) {
            changes.clear()
            if (!rules.length) return
            for (const name of originals.keys()) {
                const { change } = mergeRules(rules, name)
                if (change) changes.set(name, change)
            }
        },

        getDiscordSize(name, context) {
            const size = originals.get(name)?.(context)
            return typeof size === 'number' ? size : undefined
        },
    }
}
