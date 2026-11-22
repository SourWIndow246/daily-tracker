import { Timer } from 'lucide-react'
import { clock, isRunning, remainingMs, type FocusTimer } from './focus.timer'

/**
 * Slim pill shown on Today while a timer runs (or is paused). Tapping reopens the focus view.
 * The visible time is decorative for screen readers: the name says the state, the live region in
 * the focus view announces milestones.
 */
export function FocusPill({
  timer,
  now,
  onOpen,
}: {
  timer: FocusTimer
  now: number
  onOpen: (origin: { x: number; y: number }) => void
}) {
  const running = isRunning(timer)
  const kind = timer.phase === 'break' ? 'Break' : 'Focus'
  return (
    <button
      type="button"
      data-testid="focus-pill"
      aria-label={`${kind} ${running ? 'running' : 'paused'}. Open timer`}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        onOpen({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
      }}
      className="press shadow-1 inline-flex min-h-12 max-w-full items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium"
    >
      <Timer aria-hidden="true" className="size-4 shrink-0 text-accent" />
      <span aria-hidden="true" className="tabular">
        {clock(remainingMs(timer, now))}
      </span>
      <span aria-hidden="true" className="min-w-0 break-words text-left text-ink-muted">
        {timer.title || kind}
        {!running && ' · paused'}
      </span>
    </button>
  )
}
