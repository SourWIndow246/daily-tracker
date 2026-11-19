import type { SaveStatus as Status } from './useAutosave'

/** Always-mounted live region so "Saved" is announced when it appears. */
export function SaveStatus({ status }: { status: Status }) {
  return (
    <p
      aria-live="polite"
      className={status === 'idle' ? 'sr-only' : 'min-h-5 text-sm text-ink-muted'}
    >
      {status === 'saved' ? 'Saved' : status === 'error' ? 'Could not save. Try again.' : ''}
    </p>
  )
}
