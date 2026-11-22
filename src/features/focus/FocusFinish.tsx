import { motion, useReducedMotion } from 'motion/react'
import { Coffee, Check as CheckIcon } from 'lucide-react'
import { AnimatedCheck } from '@/ui/AnimatedCheck'
import { Button } from '@/ui/Button'
import { CAN_ANIMATE, EASE_OUT } from '@/ui/motionTokens'
import { FocusShell } from './FocusShell'
import { formatMinutes } from './focus.stats'

export interface FocusFinishProps {
  /** Which phase just ended. */
  phase: 'focus' | 'break'
  minutes: number
  title: string
  /** True when the focus was on a task that can be marked done. */
  canMarkDone: boolean
  breakMinutes: number
  origin?: { x: number; y: number }
  onMarkDone: () => void
  onBreak: () => void
  /** Close the moment (also "Another round" after a break). */
  onDone: () => void
}

const R = 70
const C = 2 * Math.PI * R

/** The peak-end moment: the ring completes, a check draws, one gentle pulse. About half a second. */
export function FocusFinish({
  phase,
  minutes,
  title,
  canMarkDone,
  breakMinutes,
  origin,
  onMarkDone,
  onBreak,
  onDone,
}: FocusFinishProps) {
  const reduce = useReducedMotion()
  const rich = CAN_ANIMATE && !reduce
  const wasFocus = phase === 'focus'
  const headline = wasFocus
    ? `${formatMinutes(minutes)} focused${title ? ' on' : ''}`
    : 'Break is over'

  return (
    <FocusShell label="Session finished" origin={origin} onRequestClose={onDone}>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        <motion.div
          className="relative size-40"
          animate={rich ? { scale: [1, 1.06, 1] } : undefined}
          transition={{ duration: 0.45, delay: 0.3, ease: EASE_OUT }}
        >
          <svg
            viewBox="0 0 160 160"
            aria-hidden="true"
            className="absolute inset-0 size-full -rotate-90"
          >
            <circle cx="80" cy="80" r={R} fill="none" strokeWidth="10" className="stroke-line/70" />
            <motion.circle
              cx="80"
              cy="80"
              r={R}
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={C}
              initial={{ strokeDashoffset: rich ? C * 0.08 : 0 }}
              animate={{ strokeDashoffset: 0 }}
              transition={{ duration: 0.25, ease: 'linear' }}
              className="stroke-accent"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-accent">
            <AnimatedCheck className="size-16" strokeWidth={3} delay={0.2} />
          </span>
        </motion.div>

        <div>
          <h1 className="font-display text-3xl" data-testid="focus-finish-headline">
            {headline}
          </h1>
          {wasFocus && title && <p className="mt-2 break-words text-xl">{title}</p>}
        </div>

        <div className="flex w-full max-w-sm flex-col gap-3">
          {wasFocus ? (
            <>
              {canMarkDone && (
                <Button data-autofocus className="min-h-14" onClick={onMarkDone}>
                  <CheckIcon aria-hidden="true" className="size-5" />
                  Mark task done
                </Button>
              )}
              <Button
                data-autofocus={canMarkDone ? undefined : true}
                variant={canMarkDone ? 'secondary' : 'primary'}
                className="min-h-14"
                onClick={onBreak}
              >
                <Coffee aria-hidden="true" className="size-5" />
                Take a {breakMinutes} min break
              </Button>
              <Button variant="ghost" className="min-h-12" onClick={onDone}>
                Done for now
              </Button>
            </>
          ) : (
            <Button data-autofocus className="min-h-14" onClick={onDone}>
              Back to it
            </Button>
          )}
        </div>
      </div>
    </FocusShell>
  )
}
