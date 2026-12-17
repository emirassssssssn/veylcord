import { Design } from '@veylcord/discord/design'
import { Component } from 'react'
import { View } from 'react-native'
import type { ReactNode } from 'react'

interface Props {
    children: ReactNode
    /** Nothing if there is no other page to go to. */
    onBack?(): void
}

const createGuard = () =>
    class BetterThemesGuard extends Component<Props, { hasFailed: boolean }> {
        state = { hasFailed: false }

        static getDerivedStateFromError = () => ({ hasFailed: true })

        componentDidCatch(error: unknown) {
            console.error('Better Themes', error)
        }

        render() {
            const { children, onBack } = this.props
            if (!this.state.hasFailed) return children
            return (
                <View style={{ gap: 16, padding: 16 }}>
                    <Design.Text color="text-default" variant="text-md/medium">
                        Something on this page didn't work. Your themes are
                        still there.
                    </Design.Text>
                    <Design.Button
                        onPress={() => this.setState({ hasFailed: false })}
                        text="Try again"
                    />
                    {onBack && (
                        <Design.Button
                            onPress={onBack}
                            text="Go back"
                            variant="secondary"
                        />
                    )}
                </View>
            )
        }
    }

let Guard: ReturnType<typeof createGuard> | undefined
/** If a page breaks, the others and the rest of Discord go on. */
export const getGuard = () => (Guard ??= createGuard())
