import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { cn } from './cn'
import { spring } from './motionTokens'

export interface ProgressRingProps {
  value: number
  max?: number
  /** Accessible name, e.g. "Day complete". */
  label: string
  /** Diameter in px. */
  size?: number
  strokeWidth?: number
  /** Soft accent-tinted disc behind the number. */
  halo?: boolean
  /** Content centred inside the ring (keep it short). */
  children?: ReactNode
  className?: string
}

/** Circular progress. The fill springs from its previous value unless reduced motion is on. */
export function ProgressRing({
  value,
  max = 1,
  label,
  size = 96,
  strokeWidth = 8,
  halo,
  children,
  className,
}: ProgressRingProps) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0
  const r = (size - strokeWidth) / 2
  const c = 2 * Math.PI * r
  const reduce = useReducedMotion()
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      className={cn('relative inline-flex items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      {halo && (
        <span
          aria-hidden="true"
          className="absolute rounded-full bg-accent/10 shadow-inset"
          style={{ inset: strokeWidth }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
        className="relative -rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-line/70"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - ratio) }}
          transition={reduce ? { duration: 0 } : spring.gentle}
          className="stroke-accent"
        />
      </svg>
      {children && (
        <div className="tabular absolute inset-0 flex items-center justify-center text-center font-medium">
          {children}
        </div>
      )}
    </div>
  )
}
