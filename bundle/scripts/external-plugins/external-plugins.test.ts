import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    test,
    vi,
} from 'vitest'
import { crc32, inflateRawSync } from 'zlib'
import { define, reset } from '../../lib/modules/tests/harness'
import { buildPlugin, buildPlugins, createRepositoryIndex } from '.'
import { validateManifest } from './manifest'
import { createZip } from './zip'
import type { PluginApi } from '@veylcord/plugins/types'

// Real libraries, with the same parts missing as before Discord started
vi.mock('../../lib/plugins/src/apis', async () => ({
    pUnscopedApi: {
        modules: {
            finders: {
                filters: await import('@veylcord/modules/finders/filters'),
            },
        },
        utils: {
            modules: { lazy: await import('@veylcord/utils/modules/lazy') },
        },
        react: {
            React: { useState: 'useState' },
            ReactNative: { View: 'View' },
            ReactJSXRuntime: { jsx: (type: unknown) => type },
        },
        get components() {
            if (!api.ready) throw new Error('Too early')
            return { Page: 'Page' }
        },
        get discord() {
            if (!api.ready) throw new Error('Too early')
            return { design: { Design: { Button: 'Button' } } }
        },
    },
}))

const api = { ready: false }

const { createOptionsFactory } = await import(
    '../../lib/plugins/src/_internal/script'
)

const Dependencies = {
    'veylcord.api': { version: '*' },
    discord: { version: '*' },
}

const Manifest = {
    format: 1,
    id: 'test.plugin',
    name: 'Test',
    version: '1.0.0',
    dependencies: Dependencies,
}

let dir: string

beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'veylcord-plugin-'))
})

afterAll(() => rm(dir, { recursive: true, force: true }))

beforeEach(() => {
    reset()
    api.ready = false
})

/** Builds a plugin from files, returning the files of its ZIP. */
async function build(
    files: Record<string, string>,
    manifest: object = Manifest,
) {
    await rm(join(dir, 'index.ts'), { force: true })
    await rm(join(dir, 'index.tsx'), { force: true })
    await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest))
    for (const name in files) await writeFile(join(dir, name), files[name])
    return unzip((await buildPlugin(dir)).zip)
}

/** Reads a ZIP through its central directory. */
function unzip(zip: Buffer) {
    const files: Record<string, string> = {}
    const end = zip.length - 22
    expect(zip.readUInt32LE(end)).toBe(0x06054b50)

    let at = zip.readUInt32LE(end + 16)
    for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
        expect(zip.readUInt32LE(at)).toBe(0x02014b50)
        const crc = zip.readUInt32LE(at + 16)
        const size = zip.readUInt32LE(at + 20)
        const nameLength = zip.readUInt16LE(at + 28)
        const name = zip.toString('utf8', at + 46, at + 46 + nameLength)

        const local = zip.readUInt32LE(at + 42)
        expect(zip.readUInt32LE(local)).toBe(0x04034b50)
        const start = local + 30 + zip.readUInt16LE(local + 26)
        const data = inflateRawSync(zip.subarray(start, start + size))
        expect(crc32(data)).toBe(crc)

        files[name] = data.toString('utf8')
        at += 46 + nameLength
    }

    expect(at).toBe(end)
    return files
}

describe('buildPlugin', () => {
    test('reads the API only where the code uses it', async () => {
        const files = await build({
            'index.tsx': `
                import Page from '@veylcord/components/Page'
                import { Design } from '@veylcord/discord/design'
                import React, { useState } from 'react'
                import * as Native from 'react-native'
                export default plugin({
                    start: () => [Page, Design.Button, React.useState, useState, Native.View, <Page />],
                })
            `,
        })

        // Evaluated before Discord starts
        const options = createOptionsFactory('test.plugin', files['index.js'])()

        api.ready = true
        expect((options.start as () => unknown)()).toEqual([
            'Page',
            'Button',
            'useState',
            'useState',
            'View',
            'Page',
        ])
    })

    test('names the script in the manifest', async () => {
        const files = await build({ 'index.ts': 'export default plugin({})' })

        expect(Object.keys(files)).toEqual(['manifest.json', 'index.js'])
        expect(JSON.parse(files['manifest.json'])).toEqual({
            ...Manifest,
            dist: { script: 'index.js' },
        })
    })

    test('runs scripts in strict mode', async () => {
        const files = await build({
            'index.ts':
                'export default plugin({ start: function () { return (function () { return this })() } })',
        })
        const { start } = createOptionsFactory('a', files['index.js'])()
        expect((start as () => unknown)()).toBeUndefined()
    })

    test.each([
        [
            'a package',
            "import 'lodash'; export default {}",
            'Cannot import "lodash"',
        ],
        [
            'internals',
            "import { pList } from '@veylcord/plugins/_'; export default { pList }",
            'Cannot import "@veylcord/plugins/_"',
        ],
        ['no default export', 'export const a = 1', 'export default plugin'],
    ])('refuses %s', async (_, code, message) => {
        await expect(build({ 'index.ts': code })).rejects.toThrow(message)
    })

    test('refuses a folder without an entry', async () => {
        await expect(build({})).rejects.toThrow('index.ts or index.tsx')
    })
})

describe('Text Replace', () => {
    test('replaces words in sent messages', async () => {
        const [plugin] = await buildPlugins('plugins', ['text-replace'])
        const script = unzip(plugin.zip)['index.js']
        const { start } = createOptionsFactory('a', script)()

        const calls: unknown[][] = []
        const { default: actions } = define(1, {
            default: {
                sendMessage: async (...args: unknown[]) => calls.push(args),
                editMessage: async () => {},
            },
        })

        const cleanups: (() => void)[] = []
        start!.call(
            {} as never,
            {
                cleanup: (...fns: typeof cleanups) => cleanups.push(...fns),
                jsonStorage: {
                    cache: { rules: [{ from: 'brb', to: 'be right back' }] },
                },
            } as unknown as PluginApi,
        )

        await actions.sendMessage('1', { content: 'ok brb!  brbx' }, true, {})
        expect(calls).toEqual([
            ['1', { content: 'ok be right back!  brbx' }, true, {}],
        ])

        for (const cleanup of cleanups) cleanup()
        await actions.sendMessage('1', { content: 'brb' })
        expect(calls[1]).toEqual(['1', { content: 'brb' }])
    })
})

describe('createRepositoryIndex', () => {
    test('lists the plugins with their checksums', async () => {
        const plugins = await buildPlugins('plugins', ['text-replace'])
        const index = createRepositoryIndex(plugins, 'https://a.com/b/', {
            name: 'Test',
        })

        const entry = index.plugins['emirassn.text-replace']
        expect(entry).toMatchObject({
            name: 'Text Replace',
            channels: { latest: '1.0.0' },
        })
        expect(entry).not.toHaveProperty('format')
        expect(entry.versions['1.0.0']).toMatchObject({
            url: 'https://a.com/b/emirassn.text-replace-1.0.0.zip',
            size: plugins[0].zip.length,
            sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
        })
    })

    test('builds the same archive twice', async () => {
        const [[first], [second]] = [
            await buildPlugins('plugins'),
            await buildPlugins('plugins'),
        ]
        expect(first.zip.equals(second.zip)).toBe(true)
    })

    test('refuses relative addresses', () => {
        expect(() => createRepositoryIndex([], 'plugins', {})).toThrow('http')
    })
})

describe('validateManifest', () => {
    test('accepts versions and ranges with every operator', () => {
        expect(() =>
            validateManifest({
                ...Manifest,
                version: '1.2-beta1',
                author: 'emirassn <1237835085206650953> (https://a.com "A")',
                icon: 'TextIcon',
                dependencies: {
                    ...Dependencies,
                    'other.plugin': { version: '>=1.0 <2', optional: true },
                    'more-plugins': {},
                },
            }),
        ).not.toThrow()
    })

    test.each([
        ['format', { format: 2 }],
        ['id', { id: '../a' }],
        ['id', { id: '.a' }],
        ['id', { id: 'a..b' }],
        ['id', { id: 'a b' }],
        ['name', { name: ' ' }],
        ['version', { version: 'v1' }],
        ['version', { version: '1.0-RC' }],
        ['icon', { icon: 'https://a.com/icon.png' }],
        ['Name <DISCORD_ID>', { author: 'A <1>' }],
        ['dist', { dist: {} }],
        ['veylcord.api', { dependencies: { discord: {} } }],
        ['"dependencies" is missing', { dependencies: undefined }],
        [
            'cannot be optional',
            { dependencies: { ...Dependencies, discord: { optional: true } } },
        ],
        [
            'version like',
            { dependencies: { ...Dependencies, a: { version: '^1.0' } } },
        ],
    ])('reports %s', (message, change) => {
        expect(() => validateManifest({ ...Manifest, ...change })).toThrow(
            message,
        )
    })
})

describe('createZip', () => {
    test('keeps names and contents', () => {
        const files = { 'a.txt': '', 'klasör/ş.txt': 'içerik '.repeat(1000) }
        const entries = Object.entries(files)
        const zip = createZip(
            entries.map(([name, text]) => ({ name, data: Buffer.from(text) })),
        )
        expect(unzip(zip)).toEqual(files)
    })
})
