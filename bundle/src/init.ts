// Initialize init libraries
import '@veylcord/react/init'
import '@veylcord/json-storage/init'

import { onRunApplication } from '@veylcord/react/native'
import { onError } from '~index'

const unsub = onRunApplication(() => {
    unsub()

    try {
        // @as-require
        import('./start')
    } catch (e) {
        onError(e)
    }
})

// Run all init plugins
// @as-require
import '~/plugins/init'
// @as-require
import '@veylcord/plugins/init'
