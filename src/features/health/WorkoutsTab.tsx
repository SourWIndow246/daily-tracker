import { useState } from 'react'
import { Dumbbell } from 'lucide-react'
import { create, useRowsInRange } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { Workout } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { plural } from '@/ui/plural'
import { Skeleton } from '@/ui/Skeleton'
import { Stat } from '@/ui/Stat'
import { ChartFigure, TrendChartLazy } from './ChartFigure'
import { INTENSITY_LABELS } from './constants'
import { WorkoutEdit } from './EditSheets'
import { workoutMinutesByWeek } from './health.logic'
import { HistoryList } from './HistoryList'
import { useDeleteWithUndo } from './useDeleteWithUndo'
import { dayLabel, useLastDays } from './range'

export function WorkoutsTab({ days, onLog }: { days: number; onLog: () => void }) {
  const { from, to } = useLastDays(days)
  const { weekStartsOn } = useSettings()
  const rows = useRowsInRange('workouts', from, to)
  const [editing, setEditing] = useState<Workout | null>(null)
  const del = useDeleteWithUndo('workouts', (r) =>
    create('workouts', {
      date: r.date,
      type: r.type,
      minutes: r.minutes,
      intensity: r.intensity,
      ...(r.note ? { note: r.note } : {}),
    }),
  )
  if (rows === undefined) return <Skeleton className="h-64 w-full" />
  if (rows.length === 0)
    return (
      <EmptyState
        icon={Dumbbell}
        title="No workouts yet"
        description="Log a walk, a run or a session at the gym to see your weekly minutes."
        action={<Button onClick={onLog}>Log a workout</Button>}
      />
    )
  const weeks = workoutMinutesByWeek(rows, weekStartsOn)
  const total = rows.reduce((s, r) => s + r.minutes, 0)
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Minutes per week" level={3} />
        <div className="mb-3 flex gap-6">
          <Stat label="Total" value={`${total} min`} />
          <Stat label="Workouts" value={rows.length} />
        </div>
        <ChartFigure
          summary={`${plural(rows.length, 'workout')} and ${plural(total, 'minute')} in this period.`}
          tableLabel="Workout minutes by week"
          columns={['Week starting', 'Minutes']}
          rows={weeks.map((w) => [dayLabel(w.weekStart), w.minutes])}
        >
          <TrendChartLazy
            kind="bar"
            color="orange"
            name="Minutes"
            data={weeks.map((w) => ({ x: dayLabel(w.weekStart), y: w.minutes }))}
          />
        </ChartFigure>
      </Card>
      <HistoryList
        rows={rows}
        summary={(r) =>
          `${r.type}, ${r.minutes} min, ${INTENSITY_LABELS[r.intensity - 1]?.toLowerCase()}${r.note ? `: ${r.note}` : ''}`
        }
        onEdit={setEditing}
        onDelete={del}
      />
      {editing && <WorkoutEdit row={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
