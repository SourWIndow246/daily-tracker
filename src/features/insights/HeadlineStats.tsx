import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { formatMoney } from '@/core/settings'
import { Card } from '@/ui/Card'
import { CountUp } from '@/ui/CountUp'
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
  if (current === null) return <span className="text-sm text-ink-muted">No data yet</span>
  // Nothing to compare against: say nothing rather than repeat "no earlier data" on every tile.
  if (previous === null) return null
  // Zero then and zero now (e.g. no workouts): a "no change" line is just noise.
  if (previous === 0 && current === 0) return null
  if (previous === 0 && current > 0) {
    return (
      <span className="inline-flex items-center gap-1 text-sm text-ink-muted">
        <ArrowUp aria-hidden="true" className="size-4" />
        <span>First this period</span>
      </span>
    )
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

/** Counts up from the previous value; `null` shows a dash. */
function Num({ n, format }: { n: number | null; format: (n: number) => string }) {
  return n === null ? dash : <CountUp value={n} format={format} />
}

export function HeadlineStats({ stats, prev }: { stats: PeriodStats; prev: PeriodStats }) {
  return (
    <Card aria-label="Headline numbers" className="p-5">
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-3 lg:grid-cols-5">
        <div>
          <Stat
            label="Average mood"
            value={<Num n={stats.avgMood} format={(n) => `${one(n)} / 5`} />}
          />
          <Delta current={stats.avgMood} previous={prev.avgMood} format={one} />
        </div>
        <div>
          <Stat
            label="Average sleep"
            value={<Num n={stats.avgSleep} format={(n) => `${one(n)} h`} />}
          />
          <Delta current={stats.avgSleep} previous={prev.avgSleep} format={(n) => `${one(n)} h`} />
        </div>
        <div>
          <Stat label="Habits done" value={<Num n={stats.habitCompletion} format={pct} />} />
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
          <Stat label="Spent" value={<Num n={stats.spend} format={formatMoney} />} />
          <Delta current={stats.spend} previous={prev.spend} format={formatMoney} />
        </div>
      </div>
    </Card>
  )
}
