import chalk from 'chalk'
import { createHash } from 'crypto'
import { mkdir, readdir, readFile, rm, writeFile } from 'fs/promises'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { exists } from '../_shared'
import { validateManifest } from './manifest'
import { buildPluginScript } from './script'
import { createZip } from './zip'
import type { SourceManifest } from './manifest'

export const Root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SourceDir = join(Root, 'plugins')
const DefaultOutDir = join(Root, 'dist', 'plugins')

export const ManifestFile = 'manifest.json'
const RepositoryFile = 'repository.json'
const ScriptFile = 'index.js'
const EntryFiles = ['index.ts', 'index.tsx']

export interface BuiltPlugin {
    manifest: SourceManifest
    file: string
    zip: Buffer
}

/** Builds every plugin in {@link sourceDir}, or only the named ones. */
export async function buildPlugins(
    sourceDir = SourceDir,
    names: string[] = [],
): Promise<BuiltPlugin[]> {
    const plugins: BuiltPlugin[] = []
    const folders = new Map<string, string>()

    for (const name of names.length ? names : await listPlugins(sourceDir)) {
        const plugin = await buildPlugin(join(sourceDir, name)).catch(error => {
            throw new Error(`${name}: ${error.message}`, { cause: error })
        })

        const { id } = plugin.manifest
        const clash = folders.get(id)
        if (clash) throw new Error(`${clash} and ${name} share the ID "${id}"`)

        folders.set(id, name)
        plugins.push(plugin)
    }

    return plugins
}

/** Builds the ZIP of the plugin in {@link dir}. */
export async function buildPlugin(dir: string): Promise<BuiltPlugin> {
    const manifest: unknown = JSON.parse(
        await readFile(join(dir, ManifestFile), 'utf8'),
    )
    validateManifest(manifest)

    const entry = await findEntry(dir)
    const script = await buildPluginScript(entry)

    const distManifest = { ...manifest, dist: { script: ScriptFile } }

    return {
        manifest,
        file: `${manifest.id}-${manifest.version}.zip`,
        zip: createZip([
            {
                name: ManifestFile,
                data: Buffer.from(JSON.stringify(distManifest, null, 2)),
            },
            { name: ScriptFile, data: Buffer.from(script) },
        ]),
    }
}

/**
 * Creates the index of a repository holding the plugins.
 *
 * @param url The folder the ZIPs are served from.
 * @param info The name, description and icon of the repository.
 */
export function createRepositoryIndex(
    plugins: BuiltPlugin[],
    url: string,
    info: object,
) {
    if (!/^https?:\/\//.test(url))
        throw new Error(`"${url}" must be an http or https address`)

    return {
        format: 1,
        ...info,
        plugins: Object.fromEntries(
            plugins.map(({ manifest, file, zip }) => {
                const { format, id, version, dependencies, ...details } =
                    manifest

                return [
                    id,
                    {
                        ...details,
                        channels: { latest: version },
                        versions: {
                            [version]: {
                                url: `${url.replace(/\/+$/, '')}/${encodeURIComponent(file)}`,
                                sha256: createHash('sha256')
                                    .update(zip)
                                    .digest('hex'),
                                size: zip.length,
                                dependencies,
                            },
                        },
                    },
                ]
            }),
        ),
    }
}

async function listPlugins(sourceDir: string) {
    const names: string[] = []

    for (const entry of await readdir(sourceDir, { withFileTypes: true }))
        if (
            entry.isDirectory() &&
            (await exists(join(sourceDir, entry.name, ManifestFile)))
        )
            names.push(entry.name)

    return names.sort()
}

async function findEntry(dir: string) {
    for (const name of EntryFiles) {
        const path = join(dir, name)
        if (await exists(path)) return path
    }

    throw new Error(`${EntryFiles.join(' or ')} is missing`)
}

async function main(names: string[]) {
    const url = takeOption(names, '--url')
    const outDir = takeOption(names, '--out') ?? DefaultOutDir

    const unknown = names.find(name => name.startsWith('-'))
    if (unknown) throw new Error(`Unknown option ${unknown}`)

    const plugins = await buildPlugins(SourceDir, names)

    await mkdir(outDir, { recursive: true })
    for (const file of await readdir(outDir)) await rm(join(outDir, file))

    for (const { file, zip } of plugins) {
        await writeFile(join(outDir, file), zip)
        console.info(chalk.cyanBright(`${file} (${zip.length} bytes)`))
    }

    if (url) {
        const info = JSON.parse(
            await readFile(join(SourceDir, RepositoryFile), 'utf8'),
        )
        const index = createRepositoryIndex(plugins, url, info)
        await writeFile(
            join(outDir, 'index.json'),
            `${JSON.stringify(index, null, 2)}\n`,
        )
        console.info(chalk.cyanBright('index.json'))
    }

    console.info(chalk.greenBright(`Built ${plugins.length} plugin(s)`))
}

/** Removes an option and its value from the arguments. */
export function takeOption(args: string[], name: string): string | undefined {
    const index = args.indexOf(name)
    if (index === -1) return

    const [, value] = args.splice(index, 2)
    if (!value || value.startsWith('-'))
        throw new Error(`${name} needs a value`)
    return value
}

if (import.meta.main)
    main(process.argv.slice(2)).catch(error => {
        console.error(chalk.red(error.message))
        process.exitCode = 1
    })
