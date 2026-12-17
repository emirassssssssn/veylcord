import { Component } from 'react'
import type { ReactNode } from 'react'

interface Props {
    children: ReactNode
    fallback: ReactNode
    /** A change of this gives the children another chance. */
    resetKey: unknown
}

/** If something in this plugin breaks, the user still gets Discord's own chat bar. */
export const createGuard = (onError: (error: unknown) => void) =>
    class BetterChatboxGuard extends Component<Props, { hasFailed: boolean }> {
        state = { hasFailed: false }

        static getDerivedStateFromError = () => ({ hasFailed: true })

        componentDidCatch(error: unknown) {
            onError(error)
        }

        componentDidUpdate({ resetKey }: Props) {
            if (this.state.hasFailed && resetKey !== this.props.resetKey)
                this.setState({ hasFailed: false })
        }

        render() {
            const { children, fallback } = this.props
            return this.state.hasFailed ? fallback : children
        }
    }
