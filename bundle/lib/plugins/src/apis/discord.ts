import defer * as DiscordActions from '@veylcord/discord/actions'
import defer * as DiscordCommonConstants from '@veylcord/discord/common/constants'
import defer * as DiscordCommonFlux from '@veylcord/discord/common/flux'
import defer * as DiscordCommonLogger from '@veylcord/discord/common/logger'
import defer * as DiscordCommonTokens from '@veylcord/discord/common/tokens'
import defer * as DiscordDesign from '@veylcord/discord/design'
import defer * as DiscordFlux from '@veylcord/discord/flux'
import defer * as DiscordModulesMainTabsV2 from '@veylcord/discord/modules/main_tabs_v2'
import defer * as DiscordNative from '@veylcord/discord/native'
import defer * as DiscordUtilsFinders from '@veylcord/discord/utils/modules/finders'
import defer * as DiscordUtilsMetroSubscriptions from '@veylcord/discord/utils/modules/metro/subscriptions'
import { defineLazyProperties } from '@veylcord/utils/object'
import { withResolvedReads } from '@veylcord/utils/proxy'
import { guardIndexInitialized } from '.'

export interface PreInitPluginApiDiscord {
    actions: PluginApiDiscord.Actions
    common: PreInitPluginApiDiscordCommon
    design: PluginApiDiscord.Design
    flux: PluginApiDiscord.Flux
    modules: PluginApiDiscord.Modules
    native: PluginApiDiscord.Native
    utils: PluginApiDiscord.Utils
}

export interface InitPluginApiDiscord extends PreInitPluginApiDiscord {
    common: InitPluginApiDiscordCommon
}

interface PreInitPluginApiDiscordCommon {
    appStartPerformance: typeof import('@veylcord/discord/common/app-start-performance')
    importTracker: typeof import('@veylcord/discord/common/import-tracker')
    utils: typeof import('@veylcord/discord/common/utils')
    /** This API is available in and after the `init` phase. */
    constants: unknown
    /** This API is available in and after the `init` phase. */
    flux: unknown
    /** This API is available in and after the `init` phase. */
    logger: unknown
    /** This API is available in and after the `init` phase. */
    tokens: unknown
}

interface InitPluginApiDiscordCommon extends PreInitPluginApiDiscordCommon {
    constants: typeof import('@veylcord/discord/common/constants')
    flux: typeof import('@veylcord/discord/common/flux')
    logger: typeof import('@veylcord/discord/common/logger')
    tokens: typeof import('@veylcord/discord/common/tokens')
}

export type PluginApiDiscord = PreInitPluginApiDiscord | InitPluginApiDiscord

export namespace PluginApiDiscord {
    export type Actions = typeof import('@veylcord/discord/actions')
    export type Common =
        | PreInitPluginApiDiscordCommon
        | InitPluginApiDiscordCommon
    export type Design = typeof import('@veylcord/discord/design')
    export type Flux = typeof import('@veylcord/discord/flux')
    export type Native = typeof import('@veylcord/discord/native')

    export interface Utils {
        modules: {
            finders: typeof import('@veylcord/discord/utils/modules/finders')
            metro: {
                subscriptions: typeof import('@veylcord/discord/utils/modules/metro/subscriptions')
            }
        }
    }

    export interface Modules {
        mainTabsV2: typeof import('@veylcord/discord/modules/main_tabs_v2')
        settings: typeof import('@veylcord/discord/modules/settings') & {
            renderer: typeof import('@veylcord/discord/modules/settings/renderer')
        }
    }
}

export const discord = defineLazyProperties(
    {
        common: defineLazyProperties(
            {
                appStartPerformance: require('@veylcord/discord/common/app-start-performance'),
                importTracker: require('@veylcord/discord/common/import-tracker'),
                utils: require('@veylcord/discord/common/utils'),
            } as InitPluginApiDiscordCommon,
            {
                constants: () => {
                    guardIndexInitialized('Discord.common.constants')
                    return DiscordCommonConstants
                },
                flux: () => {
                    guardIndexInitialized('Discord.common.flux')
                    return DiscordCommonFlux
                },
                logger: () => {
                    guardIndexInitialized('Discord.common.logger')
                    return DiscordCommonLogger
                },
                tokens: () => {
                    guardIndexInitialized('Discord.common.tokens')
                    return DiscordCommonTokens
                },
            },
        ),
        modules: defineLazyProperties({} as PluginApiDiscord.Modules, {
            mainTabsV2: () => {
                return DiscordModulesMainTabsV2
            },
            settings: () => ({
                ...require('@veylcord/discord/modules/settings'),
                renderer: require('@veylcord/discord/modules/settings/renderer'),
            }),
        }),
        utils: {
            modules: {
                finders: DiscordUtilsFinders,
                metro: {
                    subscriptions: DiscordUtilsMetroSubscriptions,
                },
            },
        },
    } as PluginApiDiscord,
    {
        actions: () => {
            guardIndexInitialized('Discord.actions')
            return withResolvedReads(DiscordActions, {
                ActionSheetActionCreatorsModuleId: 'ActionSheetActionCreators',
                AlertActionCreatorsModuleId: 'AlertActionCreators',
                ToastActionCreatorsModuleId: 'ToastActionCreators',
            })
        },
        flux: () => {
            return DiscordFlux
        },
        design: () => {
            guardIndexInitialized('Discord.design')
            return DiscordDesign
        },
        native: () => {
            return DiscordNative
        },
    },
)
