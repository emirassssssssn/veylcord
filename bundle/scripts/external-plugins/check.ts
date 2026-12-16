import chalk from 'chalk'
import { execFileSync } from 'child_process'
import { mkdir, readdir, readFile, writeFile } from 'fs/promises'
import { dirname, extname, join } from 'path'
import { parseAst } from 'rolldown/parseAst'
import { Visitor } from 'rolldown/utils'
import { parsePluginContributor } from '../../lib/plugins/src/utils'
import { exists } from '../_shared'
import { buildPlugin, ManifestFile, Root, takeOption } from './index'
import type { SourceManifest } from './manifest'

// Rules of CONTRIBUTING.md that a computer can check

const ReportFile = join(Root, 'dist', 'plugin-check.md')

const IdRegex = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/
const ReservedIdRegex = /^(?:veylcord|discord)\./

const SourceExtensions = ['.ts', '.tsx']
const FileExtensions = [...SourceExtensions, '.json', '.md']
const SettingsFiles = [
    'package.json',
    'deno.json',
    'deno.jsonc',
    'tsconfig.json',
    'node_modules',
]

const MaxLineLength = 500

/** Text direction marks, zero-width characters, and others that look like nothing. */
const InvisibleRegex =
    /[\u200b\u2060\u202a-\u202e\u2066-\u2069\u3164]|[\u{e0100}-\u{e01ef}]/u

/** Files without an effect on the built plugin. */
const UnbuiltFileRegex = /(?:\.md|\.test\.tsx?)$/

const NetworkNames = new Set([
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'EventSource',
    'sendBeacon',
])
const NativeNames = new Set([
    'native',
    'nativeModuleProxy',
    'NativeModules',
    'TurboModuleRegistry',
    '__turboModuleProxy',
])
const CodeNames = new Set(['eval', 'Function'])

const AddressRegex = /\b(?:https?|wss?):\/\/[^\s"'`]*/i
// Not design tokens
const AccountRegex = /token(?!s|i[sz])|password|authorization|cookie/i

export interface Finding {
    /** Violations of a rule are errors. Others are for the person who reviews the plugin. */
    level: 'error' | 'review'
    message: string
    /** Path from the root of the repository. */
    file?: string
    line?: number
}

export interface PluginReport {
    folder: string
    manifest?: SourceManifest
    /** Version before the change. Plugins without one are new, if there was a commit to compare with. */
    oldVersion?: string
    isNew?: boolean
    size?: number
    findings: Finding[]
}

export interface CheckResult {
    plugins: PluginReport[]
    /** About the change as a whole. */
    findings: Finding[]
}

interface Change {
    /** Changed files, as paths from the root of the repository. */
    files: string[]
    /** Manifests before the change by folder. */
    manifests: Map<string, Partial<SourceManifest>>
}

/**
 * Checks the plugins that changed since a commit, or every plugin without one.
 *
 * @param root The folder holding `plugins`.
 * @param base The commit to compare the working tree with.
 */
export async function checkPlugins(
    root = Root,
    base?: string,
): Promise<CheckResult> {
    const sourceDir = join(root, 'plugins')
    const prefix = base ? git(root, 'rev-parse', '--show-prefix').trim() : ''
    const pathOf = (folder: string) => `${prefix}plugins/${folder}/`

    const change = base ? readChange(root, prefix, base) : undefined
    const folders = await listFolders(sourceDir)
    const result: CheckResult = { plugins: [], findings: [] }

    const ids = new Map<string, string>()
    for (const folder of folders) {
        const id = await readId(join(sourceDir, folder))
        if (!id) continue

        const clash = ids.get(id)
        if (clash)
            result.findings.push({
                level: 'error',
                message: `${clash} and ${folder} share the ID "${id}"`,
                file: pathOf(folder) + ManifestFile,
            })
        ids.set(id, folder)
    }

    for (const folder of folders) {
        const path = pathOf(folder)
        const files = change?.files.filter(file => file.startsWith(path))
        if (files && !files.length) continue

        const report: PluginReport = {
            folder,
            ...(await checkPlugin(join(sourceDir, folder), path)),
        }
        result.plugins.push(report)

        if (change)
            checkUpdate(
                report,
                change.manifests,
                path + ManifestFile,
                files!.some(file => !UnbuiltFileRegex.test(file)),
            )
    }

    for (const [folder, { name, id }] of change?.manifests ?? [])
        if (!folders.includes(folder) && !ids.has(String(id)))
            result.findings.push({
                level: 'review',
                message: `Removes ${name} (${id}). Phones that have it keep it, without updates.`,
            })

    // Tools could change together with the plugin they check
    const others = change?.files.filter(
        file =>
            !file.startsWith(`${prefix}plugins/`) ||
            file.slice(prefix.length).split('/').length < 3,
    )
    if (result.plugins.length && others?.length)
        result.findings.push({
            level: 'review',
            message: `Also changes ${others.length} file(s) outside of the plugin folders, such as ${others[0]}`,
        })

    return result
}

/** Checks the files, the manifest and the build of the plugin in {@link dir}. */
async function checkPlugin(dir: string, path: string) {
    const findings = await checkFiles(dir, path)
    const file = path + ManifestFile

    try {
        const { manifest, zip } = await buildPlugin(dir)
        for (const message of manifestProblems(manifest))
            findings.push({ level: 'error', message, file })

        return { manifest, size: zip.length, findings }
    } catch (error) {
        const { message } = error as Error
        findings.push({ level: 'error', message, file })
        return { findings }
    }
}

/** Checks what only matters in our own repository, the build checks the rest. */
function manifestProblems({ id, author, description }: SourceManifest) {
    const problems: string[] = []

    if (!IdRegex.test(id))
        problems.push(
            '"id" must look like "yourname.plugin-name", in lowercase letters',
        )

    if (ReservedIdRegex.test(id))
        problems.push(`IDs like "${id}" are only for built-in plugins`)

    if (!parsePluginContributor(author ?? '')?.ids.length)
        problems.push(
            '"author" must have your Discord user ID, like "yourname <123456789012345678>"',
        )

    if (!description?.trim()) problems.push('"description" is missing')

    return problems
}

/** Compares a plugin with the version of it before the change. */
function checkUpdate(
    report: PluginReport,
    before: Change['manifests'],
    file: string,
    built: boolean,
) {
    const { folder, manifest, findings } = report
    if (!manifest) return

    const error = (message: string) =>
        findings.push({ level: 'error', message, file })

    const oldId = before.get(folder)?.id
    if (oldId && oldId !== manifest.id)
        error(
            `The ID was "${oldId}". It must stay the same, as settings and updates belong to it.`,
        )

    const old = [...before.values()].find(({ id }) => id === manifest.id)
    if (!old?.version) {
        report.isNew = true
        return
    }

    report.oldVersion = old.version
    if (built && compareVersions(manifest.version, old.version) <= 0)
        error(`"version" must be higher than ${old.version}`)

    if (old.author !== manifest.author)
        findings.push({
            level: 'review',
            message: `The author was ${old.author}`,
            file,
        })
}

/** Orders versions like Version.kt in core. */
export function compareVersions(a: string, b: string): number {
    const [numsA, labelA] = splitVersion(a)
    const [numsB, labelB] = splitVersion(b)

    for (let i = 0; i < Math.max(numsA.length, numsB.length); i++) {
        const difference = (numsA[i] ?? 0) - (numsB[i] ?? 0)
        if (difference) return difference
    }

    if (labelA === labelB) return 0
    if (!labelA) return 1
    if (!labelB) return -1
    return labelA.localeCompare(labelB, 'en', { numeric: true })
}

function splitVersion(version: string): [number[], string | undefined] {
    const [nums, label] = version.split('-')
    return [nums.split('.').map(Number), label]
}

async function checkFiles(dir: string, path: string): Promise<Finding[]> {
    const findings: Finding[] = []

    for (const entry of await readdir(dir, { withFileTypes: true })) {
        const { name } = entry
        const file = path + name

        if (SettingsFiles.includes(name))
            findings.push({
                level: 'error',
                message: 'Plugins cannot have packages or settings of a tool',
                file,
            })
        else if (entry.isDirectory())
            findings.push(...(await checkFiles(join(dir, name), `${file}/`)))
        else if (!entry.isFile())
            findings.push({
                level: 'error',
                message: 'Plugins cannot have links to other files',
                file,
            })
        else if (!FileExtensions.includes(extname(name)) && name !== 'LICENSE')
            findings.push({
                level: 'error',
                message: `Plugins can only have ${FileExtensions.join(', ')} files, and a LICENSE`,
                file,
            })
        else {
            const text = await readFile(join(dir, name), 'utf8')
            findings.push(
                ...checkText(text, name).map(finding => ({ ...finding, file })),
            )
        }
    }

    return findings
}

/** Finds text that people cannot read, and code that the reviewer has to look at. */
export function checkText(text: string, name: string): Finding[] {
    const findings: Finding[] = []
    const lines = text.split('\n')

    const invisible = lines.findIndex(line => InvisibleRegex.test(line))
    if (invisible !== -1)
        findings.push({
            level: 'error',
            message: 'This line has invisible characters',
            line: invisible + 1,
        })

    // Icons are long
    const long =
        name === ManifestFile || name.endsWith('.md')
            ? -1
            : lines.findIndex(line => line.length > MaxLineLength)
    if (long !== -1)
        findings.push({
            level: 'error',
            message: `Lines can have up to ${MaxLineLength} characters, so people can read them`,
            line: long + 1,
        })

    if (SourceExtensions.includes(extname(name)))
        findings.push(...checkCode(text, name))

    return findings
}

function checkCode(code: string, name: string): Finding[] {
    const findings = new Map<string, Finding>()

    const add = (
        level: Finding['level'],
        { start }: { start: number },
        message: string,
    ) => {
        const line = code.slice(0, start).split('\n').length
        findings.set(`${line} ${message}`, { level, message, line })
    }

    const checkString = (node: { start: number }, value: string) => {
        const address = AddressRegex.exec(value)?.[0]
        if (address) add('review', node, `Address: ${address}`)
        checkName(node, value)
    }

    const checkName = (node: { start: number }, value: string) => {
        if (NetworkNames.has(value))
            add('review', node, `Connects to the internet: ${value}`)
        if (NativeNames.has(value)) add('review', node, 'Uses native code')
        if (AccountRegex.test(value))
            add('review', node, 'Could read data of the account')
    }

    const checkCallee = (node: { start: number }, callee: object) => {
        const { name, property } = callee as {
            name?: string
            property?: { name?: string; value?: unknown }
        }
        const called = name ?? property?.name ?? property?.value
        if (CodeNames.has(String(called)))
            add(
                'error',
                node,
                `Plugins cannot run code from text: ${String(called)}`,
            )
    }

    let program: ReturnType<typeof parseAst>
    try {
        program = parseAst(code, { lang: name.endsWith('x') ? 'tsx' : 'ts' })
    } catch {
        // The build reports syntax errors
        return []
    }

    new Visitor({
        Identifier: node => checkName(node, node.name),
        Literal(node) {
            if (typeof node.value === 'string') checkString(node, node.value)
        },
        TemplateElement: node => checkString(node, node.value.raw),
        JSXText: node => checkString(node, node.value),
        CallExpression: node => checkCallee(node, node.callee),
        NewExpression: node => checkCallee(node, node.callee),
        ImportDeclaration(node) {
            if (/^@veylcord\/.*\bnative\b/.test(node.source.value))
                add('review', node, 'Uses native code')
        },
        MemberExpression(node) {
            const { property } = node
            const key = 'name' in property ? property.name : undefined
            if (key === 'constructor')
                add('review', node, 'Could run code from text: constructor')
            if (key === 'hidden') add('review', node, 'Uses hidden API')
        },
    }).visit(program)

    return [...findings.values()].sort((a, b) => a.line! - b.line!)
}

function readChange(root: string, prefix: string, base: string): Change {
    const start = git(root, 'merge-base', base, 'HEAD').trim()
    const files = [
        ...split(git(root, 'diff', '--name-only', '--no-renames', '-z', start)),
        ...split(
            git(
                root,
                'ls-files',
                '--others',
                '--exclude-standard',
                '--full-name',
                '-z',
            ),
        ),
    ]

    const manifests: Change['manifests'] = new Map()
    const oldFiles = split(
        git(root, 'ls-tree', '-r', '--name-only', '-z', start, 'plugins/'),
    )
    for (const file of oldFiles) {
        const [, folder, name, ...rest] = file.split('/')
        if (name !== ManifestFile || rest.length) continue

        manifests.set(
            folder,
            JSON.parse(git(root, 'show', `${start}:${prefix}${file}`)),
        )
    }

    return { files, manifests }
}

const split = (output: string) => output.split('\0').filter(Boolean)

const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        maxBuffer: Number.MAX_SAFE_INTEGER,
    })

async function listFolders(sourceDir: string) {
    const entries = await readdir(sourceDir, { withFileTypes: true })
    return entries
        .filter(entry => entry.isDirectory() && entry.name !== 'node_modules')
        .map(entry => entry.name)
        .sort()
}

async function readId(dir: string): Promise<string | undefined> {
    const path = join(dir, ManifestFile)
    if (!(await exists(path))) return

    try {
        return JSON.parse(await readFile(path, 'utf8'))?.id
    } catch {
        // The build reports it
        return
    }
}

/** Creates the Markdown page about the result. */
export function formatReport({ plugins, findings }: CheckResult): string {
    if (!plugins.length && !findings.length)
        return 'This change has no plugins.\n'

    const rows = plugins.map(({ folder, manifest, oldVersion, isNew, size }) =>
        [
            manifest?.name ?? folder,
            manifest?.id ?? '',
            [
                oldVersion && `${oldVersion} to`,
                manifest?.version ?? 'Does not build',
                isNew && '(new)',
            ]
                .filter(Boolean)
                .join(' '),
            manifest?.author ?? '',
            size === undefined ? '' : `${(size / 1024).toFixed(1)} KB`,
        ].map(escapeMarkdown),
    )

    const all = [...findings, ...plugins.flatMap(plugin => plugin.findings)]
    const list = (level: Finding['level']) =>
        all
            .filter(finding => finding.level === level)
            .map(finding => `- ${escapeMarkdown(formatFinding(finding))}`)

    const errors = list('error')
    const reviews = list('review')

    return [
        '## Plugins',
        '',
        '| Plugin | ID | Version | Author | ZIP |',
        '| --- | --- | --- | --- | --- |',
        ...rows.map(row => `| ${row.join(' | ')} |`),
        '',
        ...(errors.length ? ['### Must be fixed', '', ...errors, ''] : []),
        ...(reviews.length ? ['### For the reviewer', '', ...reviews, ''] : []),
        'This check does not know if a plugin is safe. Read all of its code before you merge it.',
        '',
    ].join('\n')
}

function formatFinding({ file, line, message }: Finding) {
    if (!file) return message
    return `${file}${line ? `:${line}` : ''}: ${message}`
}

/** Text from a plugin must not become a link, a picture or a part of the table. */
const escapeMarkdown = (text: string) =>
    text.replace(/\s+/g, ' ').replace(/[\\`*_[\]<>|~@&]|:(?=\/\/)/g, '\\$&')

/** Command that shows the finding next to the line on GitHub. */
export function formatAnnotation({ level, message, file, line }: Finding) {
    const escapeText = (text: string) =>
        text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')
    const escapeProperty = (text: string) =>
        escapeText(text).replace(/:/g, '%3A').replace(/,/g, '%2C')

    const properties = [
        file && `file=${escapeProperty(file)}`,
        line && `line=${line}`,
    ].filter(Boolean)

    return `::${level === 'error' ? 'error' : 'warning'} ${properties.join(',')}::${escapeText(message)}`
}

async function main(args: string[]) {
    const base = takeOption(args, '--base')
    if (args.length) throw new Error(`Unknown option ${args[0]}`)

    const result = await checkPlugins(Root, base)
    const findings = [
        ...result.findings,
        ...result.plugins.flatMap(plugin => plugin.findings),
    ]

    await mkdir(dirname(ReportFile), { recursive: true })
    await writeFile(ReportFile, formatReport(result))

    for (const finding of findings)
        if (process.env.GITHUB_ACTIONS) console.info(formatAnnotation(finding))
        else {
            const color = finding.level === 'error' ? chalk.red : chalk.yellow
            console.info(color(formatFinding(finding)))
        }

    const errors = findings.filter(({ level }) => level === 'error')
    if (errors.length) throw new Error(`${errors.length} problem(s) to fix`)

    console.info(
        chalk.greenBright(
            `Checked ${result.plugins.length} plugin(s), ${findings.length} line(s) for the reviewer`,
        ),
    )
}

if (import.meta.main)
    main(process.argv.slice(2)).catch(error => {
        console.error(chalk.red(error.message))
        process.exitCode = 1
    })
