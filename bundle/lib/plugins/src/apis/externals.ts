import defer * as Browserify from '@veylcord/externals/browserify'
import defer * as Gorhom from '@veylcord/externals/gorhom'
import defer * as ReactNativeClipboard from '@veylcord/externals/react-native-clipboard'
import defer * as ReactNativeCommunity from '@veylcord/externals/react-native-community'
import defer * as ReactNativeSafeAreaContext from '@veylcord/externals/react-native-safe-area-context'
import defer * as ReactNavigation from '@veylcord/externals/react-navigation'
import defer * as Shopify from '@veylcord/externals/shopify'
import defer * as Zustand from '@veylcord/externals/zustand'
import { defineLazyProperties } from '@veylcord/utils/object'

export interface PluginApiExternals {
    Browserify: typeof import('@veylcord/externals/browserify')
    Gorhom: typeof import('@veylcord/externals/gorhom')
    ReactNativeClipboard: typeof import('@veylcord/externals/react-native-clipboard')
    ReactNativeCommunity: typeof import('@veylcord/externals/react-native-community')
    ReactNativeSafeAreaContext: typeof import('@veylcord/externals/react-native-safe-area-context')
    ReactNavigation: typeof import('@veylcord/externals/react-navigation')
    Shopify: typeof import('@veylcord/externals/shopify')
    Zustand: typeof import('@veylcord/externals/zustand')
}

export const externals: PluginApiExternals = defineLazyProperties(
    {} as PluginApiExternals,
    {
        Browserify: () => {
            return Browserify
        },
        Gorhom: () => {
            return Gorhom
        },
        ReactNativeClipboard: () => {
            return ReactNativeClipboard
        },
        ReactNativeCommunity: () => {
            return ReactNativeCommunity
        },
        ReactNativeSafeAreaContext: () => {
            return ReactNativeSafeAreaContext
        },
        ReactNavigation: () => {
            return ReactNavigation
        },
        Shopify: () => {
            return Shopify
        },
        Zustand: () => {
            return Zustand
        },
    },
)
