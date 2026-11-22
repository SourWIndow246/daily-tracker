import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { PauseCircle } from 'lucide-react'
import { AnimatedCheck } from '@/ui/AnimatedCheck'
import { CAN_ANIMATE, EASE_EXPO, EASE_IN } from '@/ui/motionTokens'
import { pauseLabel, type PauseSpan } from './habits.rest'

export interface PauseBannerProps {
  /** The pause covering the viewed day, or null. */
  pause: PauseSpan | null
  /** Resume is offered only while the pause covers today. */
  canResume: boolean
  onResume: () => void
}

/**
 * One calm line on Today while habits are paused: "Paused until 28 Nov · Resume". Enters with a
 * 200ms ease-out slide and leaves in 120ms. Resuming leaves a short "Welcome back" in its place.
 */
export function PauseBanner({ pause, canResume, onResume }: PauseBannerProps) {
  const reduce = useReducedMotion()
  const [welcome, setWelcome] = useState(false)
  useEffect(() => {
    if (!welcome) return undefined
    const id = setTimeout(() => setWelcome(false), 1600)
    return () => clearTimeout(id)
  }, [welcome])

  const animated = CAN_ANIMATE
  const y = reduce ? 0 : -8
  const motionProps = animated
    ? {
        initial: { opacity: 0, y },
        animate: { opacity: 1, y: 0, transition: { duration: 0.2, ease: EASE_EXPO } },
        exit: { opacity: 0, y: 0, transition: { duration: 0.12, ease: EASE_IN } },
      }
    : {}

  return (
    <AnimatePresence initial={false} mode="wait">
      {pause ? (
        <motion.div
          key="paused"
          role="status"
          {...motionProps}
          className="mb-3 flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-surface-2 px-3 py-1 text-sm"
        >
          <PauseCircle aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
          <span className="min-w-0 flex-1 text-ink-muted [overflow-wrap:anywhere]">
            {pauseLabel(pause)}
            {pause.note ? ` (${pause.note})` : ''}
          </span>
          {canResume && (
            <button
              type="button"
              onClick={() => {
                setWelcome(true)
                onResume()
              }}
              className="inline-flex min-h-12 items-center rounded-md px-2 font-medium text-accent hover:bg-surface"
            >
              Resume
            </button>
          )}
        </motion.div>
      ) : welcome ? (
        <motion.div
          key="welcome"
          role="status"
          {...motionProps}
          className="mb-3 flex min-h-12 items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 text-sm"
        >
          <AnimatedCheck className="size-4 text-accent" />
          Welcome back
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
