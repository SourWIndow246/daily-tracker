import { useState } from 'react'
import { useNavigate } from 'react-router'
import { HeartPulse } from 'lucide-react'
import { todayKey } from '@/core/dates'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Skeleton } from '@/ui/Skeleton'
import { SummaryRow } from '@/ui/SummaryRow'
import { LogDaySheet } from './LogDaySheet'
import { useCycle } from './cycle.data'
import { nextPeriodShort } from './cycle.logic'

/** Today card: cycle day and the next-period estimate, with a way to log the day. */
export function CycleWidget({ date }: { date: DateKey }) {
  const { rows, byDate, summary } = useCycle()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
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
    <Card compact>
      <SummaryRow
        onClick={() => void navigate('/cycle')}
        icon={HeartPulse}
        label="Cycle"
        value={
          cycleDay !== null && next
            ? `Day ${cycleDay} · ${nextPeriodShort(next)}`
            : 'Log your period to see predictions'
        }
        action={
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {label}
          </Button>
        }
      />
      <LogDaySheet date={open ? date : null} existing={logged} onClose={() => setOpen(false)} />
    </Card>
  )
}
