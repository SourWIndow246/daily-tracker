import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@/ui/Button'

interface Props {
  children: ReactNode
  /** When this value changes (e.g. the route), the boundary clears its error. */
  resetKey?: string
}
interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('UI error:', error, info.componentStack)
  }

  componentDidUpdate(prev: Props): void {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-lg border border-line bg-surface p-6"
      >
        <h2 className="text-xl">Something went wrong</h2>
        <p className="text-ink-muted">
          Your data is safe on this device. Try again, or reload the app.
        </p>
        <Button onClick={() => this.setState({ error: null })}>Try again</Button>
      </div>
    )
  }
}
