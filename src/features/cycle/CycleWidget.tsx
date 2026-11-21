import { useState } from 'react'
import { HeartPulse } from 'lucide-react'
import { todayKey } from '@/core/dates'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { SectionHeader } from '@/ui/SectionHeader'
import { Skeleton } from '@/ui/Skeleton'
import { LogDaySheet } from './LogDaySheet'
import { useCycle } from './cycle.data'
import { nextPeriodShort } from './cycle.logic'

/** Today card: cycle day and the next-period estimate, with a way to log the day. */
export function CycleWidget({ date }: { date: DateKey }) {
  const { rows, byDate, summary } = useCycle()
  const [open, setOpen] = useState(false)
  if (rows === undefined) return <Skeleton className="h-32 w-full" />

  const { cycleDay, next } = summary
  const isToday = date === todayKey()
  const logged = byDate.get(date)
  const label = logged
    ? isToday
      ? 'Edit today'
      : 'Edit this day'
    : isToday
      ? 'Log today'
      : 'Log this day'

  return (
    <Card>
      <SectionHeader title="Cycle" to="/cycle" />
      <div className="mt-2 flex items-center gap-3">
        <HeartPulse aria-hidden="true" className="size-5 shrink-0 text-cat-pink" />
        <p className="min-w-0 flex-1" aria-live="polite">
          {cycleDay !== null && next ? (
            <>
              <span className="font-medium">Cycle day {cycleDay}</span>
              <span className="text-ink-muted"> · {nextPeriodShort(next)}</span>
            </>
          ) : (
            <span className="text-ink-muted">Log your period to see predictions</span>
          )}
        </p>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          {label}
        </Button>
      </div>
      <LogDaySheet date={open ? date : null} existing={logged} onClose={() => setOpen(false)} />
    </Card>
  )
}
