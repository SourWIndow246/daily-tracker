import { ChevronDown, Pause, Play, Plus, Square } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { cn } from '@/ui/cn'
import { CAN_ANIMATE } from '@/ui/motionTokens'
import { Button } from '@/ui/Button'
import { IconButton } from '@/ui/IconButton'
import { FocusShell } from './FocusShell'
import {
  ADD_MINUTES,
  clock,
  elapsedMs,
  isRunning,
  milestone,
  remainingMs,
  type FocusTimer,
} from './focus.timer'

const SIZE = 280
const STROKE = 10

/** Linear countdown ring (a progress indicator, so no easing): the arc drains as time passes. */
export function FocusRing({ ratio, className }: { ratio: number; className?: string }) {
  const reduce = useReducedMotion()
  const r = (SIZE - STROKE) / 2
  const c = 2 * Math.PI * r
  const left = Math.min(1, Math.max(0, ratio))
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className={cn('absolute inset-0 size-full -rotate-90', className)}
    >
      <circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={r}
        fill="none"
        strokeWidth={STROKE}
        className="stroke-line/70"
      />
      <circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={r}
        fill="none"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - left)}
        className="stroke-accent"
        style={CAN_ANIMATE && !reduce ? { transition: 'stroke-dashoffset 1s linear' } : undefined}
      />
    </svg>
  )
}

export interface FocusViewProps {
  timer: FocusTimer
  /** `Date.now()` from the caller's ticker. */
  now: number
  origin?: { x: number; y: number }
  onPause: () => void
  onResume: () => void
  onAddFive: () => void
  onStop: () => void
  /** Leave the view; the timer keeps running (shown as a pill elsewhere). */
  onMinimise: () => void
}

export function FocusView({
  timer,
  now,
  origin,
  onPause,
  onResume,
  onAddFive,
  onStop,
  onMinimise,
}: FocusViewProps) {
  const running = isRunning(timer)
  const remaining = remainingMs(timer, now)
  const isBreak = timer.phase === 'break'
  const left = remaining / timer.durationMs
  const whole = Math.round(elapsedMs(timer, now) / 60_000)

  return (
    <FocusShell
      label={isBreak ? 'Break timer' : 'Focus timer'}
      origin={origin}
      onRequestClose={onMinimise}
    >
      <div className="flex items-center justify-between px-2 pt-2">
        <IconButton icon={ChevronDown} label="Minimise, keep timer running" onClick={onMinimise} />
        <span className="px-3 text-sm font-medium text-ink-muted">
          {isBreak ? 'Break' : 'Focus'}
          {!running && ' · Paused'}
        </span>
        <span className="size-11" aria-hidden="true" />
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-4">
        <div
          className="relative aspect-square w-full max-w-[18rem]"
          role="timer"
          aria-label={isBreak ? 'Break countdown' : 'Focus countdown'}
        >
          <FocusRing ratio={left} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span aria-hidden="true" className="tabular font-display text-6xl">
              {clock(remaining)}
            </span>
            <span aria-hidden="true" className="mt-1 text-sm text-ink-muted">
              {whole} min in
            </span>
          </div>
        </div>
        {/* Polite, and the text only changes at milestones, so it is not read every second. */}
        <p className="sr-only" aria-live="polite" role="status">
          {milestone(remaining)}
        </p>

        {timer.title && (
          <p className="max-w-sm break-words text-center font-display text-2xl">{timer.title}</p>
        )}

        <div className="flex w-full max-w-sm items-center justify-center gap-3">
          <Button
            variant="secondary"
            className="min-h-14 flex-1"
            onClick={onStop}
            aria-label={isBreak ? 'Skip break' : 'Stop and log time'}
          >
            <Square aria-hidden="true" className="size-4" />
            {isBreak ? 'Skip' : 'Stop'}
          </Button>
          <Button
            data-autofocus
            className="min-h-14 flex-[1.4]"
            onClick={running ? onPause : onResume}
          >
            {running ? (
              <Pause aria-hidden="true" className="size-5" />
            ) : (
              <Play aria-hidden="true" className="size-5" />
            )}
            {running ? 'Pause' : 'Resume'}
          </Button>
          <Button
            variant="secondary"
            className="min-h-14 flex-1"
            onClick={onAddFive}
            aria-label={`Add ${ADD_MINUTES} minutes`}
          >
            <Plus aria-hidden="true" className="size-4" />
            {ADD_MINUTES} min
          </Button>
        </div>
      </div>
    </FocusShell>
  )
}
