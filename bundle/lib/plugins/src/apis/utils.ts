import * as UtilsBitset from '@veylcord/utils/bitset'
import * as UtilsCallback from '@veylcord/utils/callback'
import defer * as UtilsDiscord from '@veylcord/utils/discord'
import * as UtilsError from '@veylcord/utils/error'
import * as UtilsModulesLazy from '@veylcord/utils/modules/lazy'
import * as UtilsObject from '@veylcord/utils/object'
import * as UtilsPromise from '@veylcord/utils/promise'
import * as UtilsProxy from '@veylcord/utils/proxy'
import * as UtilsReact from '@veylcord/utils/react'
import * as UtilsTree from '@veylcord/utils/tree'
import { guardIndexInitialized } from '.'
import type { PluginApiUtils } from '@veylcord/utils/types'

export const utils = UtilsObject.defineLazyProperties(
    {
        bitset: UtilsBitset,
        callback: UtilsCallback,
        error: UtilsError,
        modules: { lazy: UtilsModulesLazy },
        object: UtilsObject,
        promise: UtilsPromise,
        proxy: UtilsProxy,
        tree: UtilsTree,
        react: UtilsReact,
    } as PluginApiUtils,
    {
        discord: () => {
            guardIndexInitialized('utils.discord')
            return UtilsDiscord
        },
    },
)
