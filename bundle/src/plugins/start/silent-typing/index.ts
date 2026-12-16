import { withProps } from '@veylcord/modules/finders/filters'
import { registerInternalPlugin } from '@veylcord/plugins/_'
import { noop } from '@veylcord/utils/callback'
import { lazyModule } from '@veylcord/utils/modules/lazy'
import manifest from './manifest.json'

registerInternalPlugin(manifest, {
    start({ cleanup }) {
        // actions/TypingActionCreators.tsx
        cleanup(
            lazyModule(
                withProps<{
                    startTyping(channelId: string): void
                    stopTyping(channelId: string): void
                }>('startTyping', 'stopTyping'),
            ).instead('startTyping', noop),
        )
    },
})
