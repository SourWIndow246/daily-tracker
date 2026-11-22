import { motion, useReducedMotion } from 'motion/react'
import { Plus } from 'lucide-react'
import type { CategoryColor } from '@/core/types'
import { AnimatedCheck } from '@/ui/AnimatedCheck'
import { catBg, catVar } from '@/ui/colors'
import { cn } from '@/ui/cn'
import { CAN_ANIMATE, EASE_OUT } from '@/ui/motionTokens'
import { progressLabel } from './habits.count'

export interface CountRingProps {
  count: number
  target: number
  unit?: string | undefined
  color: CategoryColor
  /** Diameter in px; 40 fits inside a 48px tap target. */
  size?: number
  /** Show a plus while open (the ring is the "add" affordance). Default true. */
  plus?: boolean
  className?: string
}

const STROKE = 4

/**
 * Progress ring for a count habit. The arc grows with a short ease-out tween that retargets from
 * wherever it is, so rapid taps never restart it. Reaching the target swaps the plus for the
 * check-draw and gives the whole ring one small pulse. The ring itself is an image with the
 * accessible label "12 of 20 pages"; reduced motion fills instantly and drops the pulse.
 */
export function CountRing({
  count,
  target,
  unit,
  color,
  size = 40,
  plus = true,
  className,
}: CountRingProps) {
  const reduce = useReducedMotion()
  const animated = CAN_ANIMATE && !reduce
  const done = count >= target
  const ratio = target > 0 ? Math.min(1, Math.max(0, count / target)) : 0
  const r = (size - STROKE) / 2
  const c = 2 * Math.PI * r
  return (
    <motion.span
      role="img"
      aria-label={progressLabel(count, target, unit)}
      initial={false}
      animate={animated && done ? { scale: [1, 1.12, 1] } : { scale: 1 }}
      transition={{ duration: 0.28, ease: EASE_OUT }}
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
        className="absolute inset-0 -rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={STROKE}
          className="stroke-line"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={c}
          style={{ stroke: catVar(color) }}
          initial={false}
          animate={{ strokeDashoffset: c * (1 - ratio), opacity: ratio > 0 ? 1 : 0 }}
          transition={animated ? { duration: 0.2, ease: EASE_OUT } : { duration: 0 }}
        />
      </svg>
      {done ? (
        <span
          aria-hidden="true"
          className={cn(
            'flex items-center justify-center rounded-full text-accent-ink',
            catBg[color],
          )}
          style={{ width: size - STROKE * 2 - 2, height: size - STROKE * 2 - 2 }}
        >
          <AnimatedCheck className="size-4" strokeWidth={3.5} />
        </span>
      ) : (
        plus && <Plus aria-hidden="true" className="relative size-4 text-ink-muted" />
      )}
    </motion.span>
  )
}
