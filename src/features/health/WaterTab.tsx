import { useState } from 'react'
import { Link } from 'react-router'
import { Droplets } from 'lucide-react'
import { addDays, todayKey } from '@/core/dates'
import { upsertForDate, useRowsInRange } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { WaterLog } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { Skeleton } from '@/ui/Skeleton'
import { Stat } from '@/ui/Stat'
import { ChartFigure, TrendChartLazy } from './ChartFigure'
import { WaterEdit } from './EditSheets'
import { waterStreak } from './health.logic'
import { HistoryList } from './HistoryList'
import { useDeleteWithUndo } from './useDeleteWithUndo'
import { byDateAsc, dayLabel, useLastDays } from './range'

export function WaterTab({ days }: { days: number }) {
  const { from, to } = useLastDays(days)
  const { waterGoal } = useSettings()
  const rows = useRowsInRange('waterLogs', from, to)
  // The streak can run longer than the chosen window, so it reads a year back.
  const history = useRowsInRange('waterLogs', addDays(todayKey(), -365), todayKey())
  const [editing, setEditing] = useState<WaterLog | null>(null)
  const del = useDeleteWithUndo('waterLogs', (r) =>
    upsertForDate('waterLogs', r.date, { date: r.date, glasses: r.glasses }),
  )
  if (rows === undefined || history === undefined) return <Skeleton className="h-64 w-full" />
  if (rows.length === 0)
    return (
      <EmptyState
        icon={Droplets}
        title="No water logged yet"
        description="Tap plus on the Today page each time you finish a glass."
        action={
          <Link
            to="/"
            className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-ink"
          >
            Go to Today
          </Link>
        }
      />
    )
  const sorted = byDateAsc(rows)
  const streak = waterStreak(history, waterGoal)
  const avg = rows.reduce((s, r) => s + r.glasses, 0) / rows.length
  const dayWord = streak === 1 ? 'day' : 'days'
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Glasses per day" level={3} />
        <div className="mb-3 flex gap-6">
          <Stat label="Goal streak" value={`${streak} ${dayWord}`} hint={`${waterGoal} glasses`} />
          <Stat label="Daily average" value={avg.toFixed(1)} hint="glasses" />
        </div>
        <ChartFigure
          summary={`You average ${avg.toFixed(1)} glasses a day; goal streak is ${streak} ${dayWord}.`}
          tableLabel="Glasses of water by day"
          columns={['Day', 'Glasses']}
          rows={sorted.map((r) => [dayLabel(r.date), r.glasses])}
        >
          <TrendChartLazy
            kind="bar"
            color="sky"
            name="Glasses"
            goal={waterGoal}
            goalLabel="Goal"
            data={sorted.map((r) => ({ x: dayLabel(r.date), y: r.glasses }))}
          />
        </ChartFigure>
      </Card>
      <HistoryList
        rows={rows}
        summary={(r) =>
          `${r.glasses} ${r.glasses === 1 ? 'glass' : 'glasses'}${r.glasses >= waterGoal ? ', goal met' : ''}`
        }
        onEdit={setEditing}
        onDelete={del}
      />
      {editing && <WaterEdit row={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
