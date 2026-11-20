import type { ReactNode } from 'react'
import { cn } from './cn'
import { CountUp } from './CountUp'

export interface StatProps {
  label: string
  value: ReactNode
  hint?: string
  /** 'sm' for non-numeric values such as "Not enough data". Defaults to 'lg' for numbers, 'sm' otherwise. */
  size?: 'lg' | 'sm'
  className?: string
}

/** Big tabular number with a small label, e.g. "Current streak / 12 days". Whole numbers count up. */
export function Stat({ label, value, hint, size, className }: StatProps) {
  const small = (size ?? (typeof value === 'number' ? 'lg' : 'sm')) === 'sm'
  return (
    <div className={cn('flex flex-col', className)}>
      <span className="text-sm text-ink-muted">{label}</span>
      <span
        className={cn(
          'tabular font-display font-semibold leading-tight tracking-tight',
          small ? 'text-lg' : 'text-[1.75rem]',
        )}
      >
        {typeof value === 'number' && Number.isInteger(value) ? <CountUp value={value} /> : value}
      </span>
      {hint && <span className="text-sm text-ink-muted">{hint}</span>}
    </div>
  )
}
