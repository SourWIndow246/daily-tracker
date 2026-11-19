import type { ReactNode } from 'react'
import { cn } from './cn'
import { CountUp } from './CountUp'

export interface StatProps {
  label: string
  value: ReactNode
  hint?: string
  className?: string
}

/** Big tabular number with a small label, e.g. "Current streak / 12 days". Whole numbers count up. */
export function Stat({ label, value, hint, className }: StatProps) {
  return (
    <div className={cn('flex flex-col', className)}>
      <span className="text-sm text-ink-muted">{label}</span>
      <span className="tabular font-display text-[1.75rem] font-semibold leading-tight tracking-tight">
        {typeof value === 'number' && Number.isInteger(value) ? <CountUp value={value} /> : value}
      </span>
      {hint && <span className="text-sm text-ink-muted">{hint}</span>}
    </div>
  )
}
