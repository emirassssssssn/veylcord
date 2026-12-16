import { beforeEach, describe, expect, test, vi } from 'vitest'
import { define, reset } from '../../../lib/modules/tests/harness'
import type { PluginApi, PluginOptions } from '@veylcord/plugins/types'

const { plugins } = vi.hoisted(() => ({
    plugins: new Map<string, PluginOptions>(),
}))

vi.mock('@veylcord/plugins/_', () => ({
    registerInternalPlugin: (manifest: { id: string }, options: object) =>
        plugins.set(manifest.id, options),
}))

await import('../start/silent-typing')
await import('../start/no-reply-mention')
await import('../start/clean-links')

beforeEach(reset)

/** Starts a plugin, returning the function to stop it. */
function start(id: string) {
    const cleanups: (() => void)[] = []
    const api = { cleanup: (...fns: typeof cleanups) => cleanups.push(...fns) }
    plugins.get(id)!.start!.call({} as never, api as unknown as PluginApi)

    return () => {
        for (const cleanup of cleanups) cleanup()
    }
}

/** Modules shaped like the ones in Discord 352.6. */
function defineTyping() {
    const sent: string[] = []
    const { default: typing } = define(1, {
        default: {
            startTyping: (channelId: string) => sent.push(`start ${channelId}`),
            stopTyping: (channelId: string) => sent.push(`stop ${channelId}`),
        },
    })
    return { sent, typing }
}

function defineReplies() {
    const replies: object[] = []
    const actions = define(2, {
        createPendingReply: (options: object) => void replies.push(options),
        createShallowPendingReply: (options: object) =>
            void replies.push(options),
        setPendingReplyShouldMention: () => {},
    })
    return { replies, actions }
}

function defineMessages() {
    const calls: unknown[][] = []
    const { default: actions } = define(3, {
        default: {
            sendMessage: async (...args: unknown[]) => calls.push(args),
            editMessage: async (...args: unknown[]) => calls.push(args),
        },
    })
    return { calls, actions }
}

describe('Silent Typing', () => {
    test.each(['before', 'after'])('stays silent, started %s Discord', when => {
        const early = when === 'before' && start('veylcord.silent-typing')
        const { sent, typing } = defineTyping()
        const stop = early || start('veylcord.silent-typing')

        typing.startTyping('1')
        expect(sent).toEqual([])

        stop()
        typing.startTyping('1')
        typing.stopTyping('1')
        expect(sent).toEqual(['start 1', 'stop 1'])
    })
})

describe('No Reply Mention', () => {
    test('starts replies without the mention', () => {
        const { replies, actions } = defineReplies()
        const stop = start('veylcord.no-reply-mention')

        const options = {
            message: { id: '1' },
            channel: { id: '2' },
            shouldMention: true,
            showMentionToggle: true,
        }
        actions.createPendingReply(options)
        expect(replies).toEqual([{ ...options, shouldMention: false }])

        // Restored drafts keep their choice
        actions.createShallowPendingReply(options)
        expect(replies[1]).toBe(options)

        stop()
        actions.createPendingReply(options)
        expect(replies[2]).toBe(options)
    })
})

describe('Clean Links', () => {
    test('cleans sent and edited messages', async () => {
        const { calls, actions } = defineMessages()
        const stop = start('veylcord.clean-links')

        const message = { content: 'https://youtu.be/1?si=2', tts: false }
        const options = { nonce: '1' }
        await actions.sendMessage('1', message, undefined, options)
        await actions.editMessage('1', '2', { content: message.content })

        expect(calls).toEqual([
            [
                '1',
                { content: 'https://youtu.be/1', tts: false },
                undefined,
                options,
            ],
            ['1', '2', { content: 'https://youtu.be/1' }],
        ])
        expect(message.content).toBe('https://youtu.be/1?si=2')

        stop()
        await actions.sendMessage('1', message)
        expect(calls[2]).toEqual(['1', message])
    })

    test('passes messages without text through', async () => {
        const { calls, actions } = defineMessages()
        start('veylcord.clean-links')

        const message = { content: '' }
        await actions.sendMessage('1', message)
        await actions.sendMessage('1', undefined)
        expect(calls).toEqual([
            ['1', message],
            ['1', undefined],
        ])
    })
})
