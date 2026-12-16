import { ReservedDependencyIds } from '../../lib/plugins/src/_internal/manifest'
import { parsePluginContributor } from '../../lib/plugins/src/utils'

// Same rules as ExternalManifest.kt and Version.kt in core

const ManifestFormat = 1
const MaxIconDataUrlLength = 128 * 1024

const IdRegex = /^[a-zA-Z0-9.-]+$/
const VersionRegex = /^\d+(?:\.\d+)*(?:-[a-z0-9]+)?$/
const RangeBoundRegex = /^(?:<=|>=|<|>|=)\d+(?:\.\d+)*$/
const UriSchemeRegex = /^[a-z][a-z0-9+.-]*:/i

export interface PluginDependency {
    version?: string
    optional?: boolean
}

/** `manifest.json` as written by the plugin author. */
export interface SourceManifest {
    format: number
    id: string
    name: string
    description?: string
    author?: string
    contributors?: string[]
    icon?: string
    version: string
    dependencies: Record<string, PluginDependency>
}

/** Validates a manifest, reporting every problem at once. */
export function validateManifest(
    manifest: unknown,
): asserts manifest is SourceManifest {
    const problems = problemsOf(manifest)
    if (problems.length) throw new Error(problems.join('\n'))
}

function problemsOf(manifest: any): string[] {
    if (typeof manifest !== 'object' || manifest === null)
        return ['manifest.json must hold an object']

    const problems: string[] = []
    const { format, id, name, version, icon, dependencies } = manifest

    if (format !== ManifestFormat)
        problems.push(`"format" must be ${ManifestFormat}`)

    if (!isValidId(id))
        problems.push(
            '"id" must hold letters, digits, dots and dashes only, without a leading dot or two dots in a row',
        )

    if (typeof name !== 'string' || !name.trim())
        problems.push('"name" is missing')

    if (typeof version !== 'string' || !VersionRegex.test(version))
        problems.push('"version" must look like "1.2.0" or "1.2.0-beta1"')

    if (
        manifest.description !== undefined &&
        typeof manifest.description !== 'string'
    )
        problems.push('"description" must be a string')

    for (const contributor of [
        manifest.author ?? [],
        manifest.contributors ?? [],
    ].flat())
        if (
            typeof contributor !== 'string' ||
            !parsePluginContributor(contributor)
        )
            problems.push(
                `${JSON.stringify(contributor)} must look like "Name <DISCORD_ID> (LINK \\"LABEL\\")"`,
            )

    if (icon !== undefined && !isValidIcon(icon))
        problems.push(
            `"icon" must be a Discord asset name, or a data: URL up to ${MaxIconDataUrlLength} characters`,
        )

    if ('dist' in manifest)
        problems.push('"dist" is written by the build, remove it')

    if (typeof dependencies !== 'object' || dependencies === null)
        problems.push('"dependencies" is missing')

    for (const reserved of ReservedDependencyIds)
        if (!dependencies?.[reserved])
            problems.push(`"dependencies" must hold "${reserved}"`)

    for (const [depId, dependency] of Object.entries<any>(dependencies ?? {})) {
        if (!isValidId(depId))
            problems.push(`Dependency "${depId}" is not a valid plugin ID`)

        const range = dependency?.version
        if (range !== undefined && !isValidRange(range))
            problems.push(
                `Dependency "${depId}" must have a version like "*" or ">=1.0 <2"`,
            )

        if (dependency?.optional && ReservedDependencyIds.has(depId))
            problems.push(`Dependency "${depId}" cannot be optional`)
    }

    return problems
}

function isValidId(id: unknown): id is string {
    return (
        typeof id === 'string' &&
        IdRegex.test(id) &&
        !id.includes('..') &&
        !id.startsWith('.')
    )
}

function isValidIcon(icon: unknown) {
    if (typeof icon !== 'string') return false
    if (icon.startsWith('data:')) return icon.length <= MaxIconDataUrlLength
    return !UriSchemeRegex.test(icon)
}

function isValidRange(range: unknown) {
    if (typeof range !== 'string') return false
    if (range.trim() === '*') return true
    return range
        .trim()
        .split(/\s+/)
        .every(bound => RangeBoundRegex.test(bound))
}
