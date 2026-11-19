import { useState } from 'react'
import { Link } from 'react-router'
import { Moon } from 'lucide-react'
import { upsertForDate, useRowsInRange } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { SleepLog } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { Skeleton } from '@/ui/Skeleton'
import { Stat } from '@/ui/Stat'
import { ChartFigure, TrendChartLazy } from './ChartFigure'
import { SLEEP_QUALITY_LABELS } from './constants'
import { SleepEdit } from './EditSheets'
import { avgSleep, sleepDebt } from './health.logic'
import { HistoryList } from './HistoryList'
import { StatNumber } from './StatNumber'
import { useDeleteWithUndo } from './useDeleteWithUndo'
import { byDateAsc, dayLabel, useLastDays } from './range'

const h = (n: number) => `${Number(n.toFixed(1))} h`

export function SleepTab({ days }: { days: number }) {
  const { from, to } = useLastDays(days)
  const { sleepGoalHours } = useSettings()
  const rows = useRowsInRange('sleepLogs', from, to)
  const [editing, setEditing] = useState<SleepLog | null>(null)
  const del = useDeleteWithUndo('sleepLogs', (r) =>
    upsertForDate('sleepLogs', r.date, {
      date: r.date,
      bedTime: r.bedTime,
      wakeTime: r.wakeTime,
      hours: r.hours,
      quality: r.quality,
    }),
  )
  if (rows === undefined) return <Skeleton className="h-64 w-full" />
  if (rows.length === 0)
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
  const sorted = byDateAsc(rows)
  const avg = avgSleep(rows) ?? 0
  const debt = sleepDebt(rows, sleepGoalHours)
  return (
    <div className="flex flex-col gap-4">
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
          summary={`You averaged ${h(avg)} a night against a ${h(sleepGoalHours)} goal, ${h(debt)} short in total.`}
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
      <HistoryList
        rows={rows}
        summary={(r) =>
          `${h(r.hours)}, ${r.bedTime} to ${r.wakeTime}, ${SLEEP_QUALITY_LABELS[r.quality - 1]?.toLowerCase()}`
        }
        onEdit={setEditing}
      />
      {editing && <SleepEdit row={editing} onClose={() => setEditing(null)} onDelete={del} />}
    </div>
  )
}
