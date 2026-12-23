import { useState } from 'react'
import { Link } from 'react-router'
import { Moon } from 'lucide-react'
import { upsertForDate, useRowsInRange } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { DateKey, SleepLog } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { Skeleton } from '@/ui/Skeleton'
import { Stat } from '@/ui/Stat'
import { ChartFigure, TrendChartLazy } from './ChartFigure'
import { SLEEP_QUALITY_LABELS } from './constants'
import { NapsEdit, SleepEdit } from './EditSheets'
import { avgSleep, sleepDebt } from './health.logic'
import { HistoryList } from './HistoryList'
import { fmtMinutes, napMinutesByDate, withNaps } from './naps.logic'
import { StatNumber } from './StatNumber'
import { useDeleteWithUndo } from './useDeleteWithUndo'
import { byDateAsc, dayLabel, useLastDays } from './range'

/** A day in the history. Without a night it is there for its naps, and counts in no figure. */
interface Day {
  id: string
  date: DateKey
  night: SleepLog | null
}

const h = (n: number) => `${Number(n.toFixed(1))} h`

export function SleepTab({ days }: { days: number }) {
  const { from, to } = useLastDays(days)
  const { sleepGoalHours } = useSettings()
  const rows = useRowsInRange('sleepLogs', from, to)
  const naps = useRowsInRange('naps', from, to)
  const [editing, setEditing] = useState<Day | null>(null)
  const del = useDeleteWithUndo('sleepLogs', (r) =>
    upsertForDate('sleepLogs', r.date, {
      date: r.date,
      bedTime: r.bedTime,
      wakeTime: r.wakeTime,
      hours: r.hours,
      quality: r.quality,
    }),
  )
  if (rows === undefined || naps === undefined) return <Skeleton className="h-64 w-full" />
  if (rows.length === 0 && naps.length === 0)
    return (
      <EmptyState
        icon={Moon}
        title="No sleep logged yet"
        description="Log last night's sleep to see your average and any sleep debt."
        action={
          <Link
            to="/"
            className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-ink"
          >
            Log last night
          </Link>
        }
      />
    )
  // Totals count naps; `rows` stays the stored nights, because editing and undo write those back.
  const totals = withNaps(rows, naps)
  const napMinutes = napMinutesByDate(naps)
  const nights = new Set(rows.map((r) => r.date))
  const history: Day[] = [
    ...rows.map((night) => ({ id: night.id, date: night.date, night })),
    ...[...napMinutes.keys()]
      .filter((date) => !nights.has(date))
      .map((date) => ({ id: `naps-${date}`, date, night: null })),
  ]
  const sorted = byDateAsc(totals)
  const avg = avgSleep(totals) ?? 0
  const debt = sleepDebt(totals, sleepGoalHours)
  const per = naps.length > 0 ? 'a day, naps included,' : 'a night'
  return (
    <div className="flex flex-col gap-4">
      {rows.length > 0 && (
        <Card>
          <CardHeader title="Hours slept" level={3} />
          <div className="mb-3 flex gap-6">
            <Stat
              label="Average"
              value={<StatNumber value={avg} decimals={1} suffix=" h" />}
              hint={`goal ${h(sleepGoalHours)}`}
            />
            <Stat
              label="Sleep debt"
              value={<StatNumber value={debt} decimals={1} suffix=" h" />}
              hint="short of goal"
            />
          </div>
          <ChartFigure
            summary={`You averaged ${h(avg)} ${per} against a ${h(sleepGoalHours)} goal, ${h(debt)} short in total.`}
            tableLabel="Hours slept by night"
            columns={['Night', 'Hours']}
            rows={sorted.map((r) => [dayLabel(r.date), r.hours])}
          >
            <TrendChartLazy
              kind="bar"
              color="sky"
              name="Hours"
              goal={sleepGoalHours}
              goalLabel="Goal"
              data={sorted.map((r) => ({ x: dayLabel(r.date), y: r.hours }))}
            />
          </ChartFigure>
        </Card>
      )}
      <HistoryList
        rows={history}
        summary={({ date, night: r }) => {
          const nap = napMinutes.get(date)
          if (!r) return `Night not logged, ${fmtMinutes(nap ?? 0)} napping`
          return `${h(r.hours)}, ${r.bedTime} to ${r.wakeTime}, ${SLEEP_QUALITY_LABELS[r.quality - 1]?.toLowerCase()}${nap ? `, + ${fmtMinutes(nap)} napping` : ''}`
        }}
        onEdit={setEditing}
      />
      {editing?.night && (
        <SleepEdit row={editing.night} onClose={() => setEditing(null)} onDelete={del} />
      )}
      {editing && !editing.night && (
        <NapsEdit date={editing.date} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}
