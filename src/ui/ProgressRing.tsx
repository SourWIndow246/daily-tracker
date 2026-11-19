import type { ReactNode } from 'react'
import { cn } from './cn'

export interface ProgressRingProps {
  value: number
  max?: number
  /** Accessible name, e.g. "Day complete". */
  label: string
  /** Diameter in px. */
  size?: number
  strokeWidth?: number
  /** Content centred inside the ring (keep it short). */
  children?: ReactNode
  className?: string
}

/** Circular progress. Fill uses the accent token and animates unless reduced motion is on. */
export function ProgressRing({
  value,
  max = 1,
  label,
  size = 96,
  strokeWidth = 8,
  children,
  className,
}: ProgressRingProps) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0
  const r = (size - strokeWidth) / 2
  const c = 2 * Math.PI * r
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
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-surface-2"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - ratio)}
          className="stroke-accent transition-[stroke-dashoffset] duration-500"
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
