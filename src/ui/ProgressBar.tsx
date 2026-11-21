import { motion, useReducedMotion } from 'motion/react'
import type { CategoryColor } from '@/core/types'
import { catBg } from './colors'
import { cn } from './cn'
import { spring } from './motionTokens'

export interface ProgressBarProps {
  value: number
  max: number
  /** Accessible name, e.g. "Food budget". */
  label: string
  color?: CategoryColor
  /** Turns the fill to the danger token when value exceeds max. */
  warnOver?: boolean
  /** Hairline height (1.5) for compact rows. */
  thin?: boolean
  className?: string
}

export function ProgressBar({
  value,
  max,
  label,
  color,
  warnOver,
  thin,
  className,
}: ProgressBarProps) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0
  const over = warnOver && value > max
  const reduce = useReducedMotion()
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn(
        thin ? 'h-1.5' : 'h-2',
        'w-full overflow-hidden rounded-full bg-surface-2 shadow-inset',
        className,
      )}
    >
      {/* Full-width fill slid left by the unfilled share: transform only, ends stay round. */}
      <motion.div
        className={cn(
          'h-full w-full rounded-full',
          over ? 'bg-danger' : color ? catBg[color] : 'bg-accent',
        )}
        initial={{ x: '-100%' }}
        animate={{ x: `${(ratio - 1) * 100}%` }}
        transition={reduce ? { duration: 0 } : spring.gentle}
      />
    </div>
  )
}
