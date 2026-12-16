import { lookupModule } from '@veylcord/modules/finders'
import { withName } from '@veylcord/modules/finders/filters'
import type { DiscordModules } from '@veylcord/discord/types'
import type { Metro } from '@veylcord/modules/types'

// ../discord_common/js/packages/logger/Logger.tsx
export const [Logger, LoggerModuleId] = lookupModule(
    withName<typeof DiscordModules.Logger>('Logger'),
) as [typeof DiscordModules.Logger, Metro.ModuleID]
