import type { CategoryColor } from '@/core/types'
import { catBg } from './colors'
import { cn } from './cn'

export interface ProgressBarProps {
  value: number
  max: number
  /** Accessible name, e.g. "Food budget". */
  label: string
  color?: CategoryColor
  /** Turns the fill to the danger token when value exceeds max. */
  warnOver?: boolean
  className?: string
}

export function ProgressBar({ value, max, label, color, warnOver, className }: ProgressBarProps) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0
  const over = warnOver && value > max
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-surface-2', className)}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-500',
          over ? 'bg-danger' : color ? catBg[color] : 'bg-accent',
        )}
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  )
}
