import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { formatMoney } from '@/core/settings'
import { Card } from '@/ui/Card'
import { Stat } from '@/ui/Stat'
import type { PeriodStats } from './insights.logic'

interface DeltaProps {
  current: number | null
  previous: number | null
  /** Formats the absolute difference, e.g. "0.4" or "₹120.00". */
  format: (absDiff: number) => string
}

/** Change versus the previous period. Direction is an icon and words, never colour alone. */
export function Delta({ current, previous, format }: DeltaProps) {
  if (current === null || previous === null) {
    return <span className="text-sm text-ink-muted">No earlier data</span>
  }
  const diff = current - previous
  // Differences that round to zero in the display count as no change.
  const shown = format(Math.abs(diff))
  const flat = Math.abs(diff) < 1e-9 || /^[^1-9]*$/.test(shown)
  const Icon = flat ? Minus : diff > 0 ? ArrowUp : ArrowDown
  const text = flat ? 'No change vs previous' : `${diff > 0 ? 'Up' : 'Down'} ${shown} vs previous`
  return (
    <span className="inline-flex items-center gap-1 text-sm text-ink-muted">
      <Icon aria-hidden="true" className="size-4" />
      <span>{text}</span>
    </span>
  )
}

const dash = '–'
const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1)
const pct = (n: number) => `${Math.round(n * 100)}%`

export function HeadlineStats({ stats, prev }: { stats: PeriodStats; prev: PeriodStats }) {
  return (
    <Card aria-label="Headline numbers">
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-3 lg:grid-cols-5">
        <div>
          <Stat
            label="Average mood"
            value={stats.avgMood === null ? dash : `${one(stats.avgMood)} / 5`}
          />
          <Delta current={stats.avgMood} previous={prev.avgMood} format={one} />
        </div>
        <div>
          <Stat
            label="Average sleep"
            value={stats.avgSleep === null ? dash : `${one(stats.avgSleep)} h`}
          />
          <Delta current={stats.avgSleep} previous={prev.avgSleep} format={(n) => `${one(n)} h`} />
        </div>
        <div>
          <Stat
            label="Habits done"
            value={stats.habitCompletion === null ? dash : pct(stats.habitCompletion)}
          />
          <Delta
            current={stats.habitCompletion}
            previous={prev.habitCompletion}
            format={(n) => `${Math.round(n * 100)} pts`}
          />
        </div>
        <div>
          <Stat label="Workouts" value={stats.workouts} />
          <Delta current={stats.workouts} previous={prev.workouts} format={String} />
        </div>
        <div>
          <Stat label="Spent" value={formatMoney(stats.spend)} />
          <Delta current={stats.spend} previous={prev.spend} format={formatMoney} />
        </div>
      </div>
    </Card>
  )
}
