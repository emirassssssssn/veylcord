import { registerInternalPlugin } from '@veylcord/plugins/_'
import manifest from './manifest.json'

if (__BUILD_FLAG_DEFAULT_PLUGIN_REPOSITORY_STUBS__)
    registerInternalPlugin(manifest, {})
