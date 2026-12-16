import type { AnyObject } from '@veylcord/utils/types'
import type { JsonStorage, JsonStorageOptions } from '.'

declare module '@veylcord/plugins/types' {
    export interface UnscopedPreInitPluginApi {
        jsonStorage: typeof import('@veylcord/json-storage')
    }

    export interface PluginApiExtensionsOptions {
        jsonStorage?: AnyObject
    }

    export interface PluginOptions<O extends PluginApiExtensionsOptions> {
        jsonStorage?: JsonStorageOptions<NonNullable<O['jsonStorage']>> & {
            /**
             * File name (or relative path) of the storage document inside the
             * plugin's storage directory.
             *
             * @default 'storage.json'
             */
            file?: string
        }
    }

    export interface InitPluginApi<O extends PluginApiExtensionsOptions> {
        /**
         * The plugin JSON storage.
         */
        jsonStorage: JsonStorage<NonNullable<O['jsonStorage']>>
    }
}
