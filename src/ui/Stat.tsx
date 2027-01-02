import type { ReactNode } from 'react'
import { cn } from './cn'
import { CountUp } from './CountUp'

export interface StatProps {
  label: string
  value: ReactNode
  hint?: string
  /** Same default for numbers and text, so stats side by side always match. */
  size?: 'lg' | 'sm'
  className?: string
}

/** Big tabular number with a small label, e.g. "Current streak / 12 days". Whole numbers count up. */
export function Stat({ label, value, hint, size = 'sm', className }: StatProps) {
  return (
    <div className={cn('flex flex-col', className)}>
      <span className="text-sm text-ink-muted">{label}</span>
      <span
        className={cn(
          'tabular font-display font-semibold leading-tight tracking-tight',
          size === 'sm' ? 'text-xl lg:text-2xl' : 'text-[1.75rem]',
        )}
      >
        {typeof value === 'number' && Number.isInteger(value) ? <CountUp value={value} /> : value}
      </span>
      {hint && <span className="text-sm text-ink-muted">{hint}</span>}
    </div>
  )
}
