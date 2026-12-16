import * as PluginApiReact_ from '@veylcord/react'
import * as PluginApiReactJsxRuntime from '@veylcord/react/jsx-runtime'
import * as PluginApiReactNative from '@veylcord/react/native'
import { spreadDescriptors } from '.'

export type PluginApiReact = typeof PluginApiReact_ & {
    jsxRuntime: typeof PluginApiReactJsxRuntime
    native: typeof PluginApiReactNative
}

export const react: PluginApiReact = spreadDescriptors(PluginApiReact_, {
    jsxRuntime: PluginApiReactJsxRuntime,
    native: PluginApiReactNative,
})
