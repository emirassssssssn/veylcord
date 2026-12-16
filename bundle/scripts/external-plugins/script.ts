import { transform } from '@swc/core'
import { spawnSync } from 'child_process'
import { rolldown } from 'rolldown'
import { HermesSwcEnv } from '../plugins/hermes-swc'
import { findHermesC } from '../plugins/hermesc'
import {
    importMapOf,
    partitionModules,
    serializeImportMap,
} from '../typegen/helpers'
import { getLibraries } from '../typegen/libs'
import { Exports, PublicApi } from '../typegen/shared'
import type { ImportMapEntry } from '../typegen/shared'

/** Values of `require()` calls in a plugin script, keyed by import specifier. */
const ApiValues = getApiValues()

/**
 * Compiles a plugin to the script Veylcord evaluates.
 *
 * Veylcord evaluates `return <script>` with `veylcord` and `plugin` as parameters, and reads `default` of the result.
 * That happens before most of the API exists, so imports are only read where the code uses them.
 */
export async function buildPluginScript(entry: string): Promise<string> {
    const { code, imports } = await bundlePlugin(entry)

    const { code: commonJs } = await transform(code, {
        configFile: false,
        swcrc: false,
        env: HermesSwcEnv,
        module: {
            type: 'commonjs',
            // Imports become functions called at every use
            lazy: true,
            importInterop: 'none',
            // Set on the wrapper
            strictMode: false,
        },
    })

    const values = imports.map(
        specifier =>
            `${JSON.stringify(specifier)}: function () { return ${ApiValues.get(specifier)}; }`,
    )

    const script = `(function (api) {
"use strict";
var exports = {};
function require(id) { return api[id](); }
${commonJs.trim()}
return exports;
})({${values.join(', ')}})`

    assertCompiles(script)
    return script
}

async function bundlePlugin(entry: string) {
    const bundle = await rolldown({
        input: entry,
        platform: 'browser',
        transform: { jsx: { runtime: 'automatic' } },
        tsconfig: false,
        treeshake: true,
        plugins: [
            {
                name: 'plugin-api',
                resolveId(specifier, importer) {
                    if (!importer || /^[./\\]/.test(specifier)) return null

                    if (ApiValues.has(specifier))
                        return {
                            id: specifier,
                            external: true,
                            moduleSideEffects: false,
                        }

                    throw new Error(
                        `Cannot import "${specifier}". Plugins can import their own files and:\n` +
                            [...ApiValues.keys()].join('\n'),
                    )
                },
            },
        ],
    })

    try {
        const {
            output: [chunk, ...rest],
        } = await bundle.generate({ format: 'esm', minify: 'dce-only' })

        if (rest.length)
            throw new Error('A plugin must fit in one script, without import()')

        if (!chunk.exports.includes('default'))
            throw new Error(
                'The entry must have `export default plugin({ ... })`',
            )

        return { code: chunk.code, imports: chunk.imports }
    } finally {
        await bundle.close()
    }
}

/** Compiles the script like the app does, so unsupported syntax fails here. */
function assertCompiles(script: string) {
    const { status, stderr } = spawnSync(
        findHermesC().binPath,
        ['-emit-binary', '-O0'],
        {
            input: `(function (veylcord, plugin) { return ${script}\n})`,
            maxBuffer: Number.MAX_SAFE_INTEGER,
        },
    )

    if (status !== 0)
        throw new Error(`Hermes cannot compile the script:\n${stderr}`)
}

function getApiValues(): Map<string, string> {
    const [publicModules] = partitionModules(getLibraries())
    const importMap = serializeImportMap(
        importMapOf(Exports.importMap, PublicApi, publicModules),
    )

    return new Map([
        // React has no default export, it is the default export
        [
            'react',
            'Object.create(veylcord.react.React, { default: { value: veylcord.react.React } })',
        ],
        ['react/jsx-runtime', 'veylcord.react.ReactJSXRuntime'],
        ['react-native', 'veylcord.react.ReactNative'],
        // One module in the types package, two in this workspace
        ['@veylcord/modules/metro/subscriptions', 'veylcord.modules.metro'],
        ['@veylcord/modules/metro/utils', 'veylcord.modules.metro'],
        ...Object.entries(importMap).map(
            ([specifier, entry]): [string, string] => [
                specifier,
                apiValueOf(entry),
            ],
        ),
    ])
}

function apiValueOf(entry: ImportMapEntry) {
    if (typeof entry === 'string') return entry
    return `{ ${entry.interop}: ${entry.global} }`
}
