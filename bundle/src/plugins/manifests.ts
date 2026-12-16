import { registerInternalManifest } from '@veylcord/plugins/_'
import type { InternalPluginManifest } from '@veylcord/plugins/_'

const manifests = import.meta.glob<InternalPluginManifest>(
    './*/*/manifest.json',
    {
        eager: true,
        import: 'default',
    },
)

for (const manifest of Object.values(manifests)) {
    if (manifest.build?.devOnly && !__DEV__) continue
    // Stubs of the default repository
    if (
        manifest.defaultSource === true &&
        !__BUILD_FLAG_DEFAULT_PLUGIN_REPOSITORY_STUBS__
    )
        continue

    registerInternalManifest(manifest)
}
