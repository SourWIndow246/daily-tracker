import { useState } from 'react'
import { Link } from 'react-router'
import { CloudSun } from 'lucide-react'
import { upsertForDate, useRowsInRange } from '@/core/repo'
import type { MoodLog } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { plural } from '@/ui/plural'
import { Skeleton } from '@/ui/Skeleton'
import { Stat } from '@/ui/Stat'
import { ChartFigure, TrendChartLazy } from './ChartFigure'
import { MIN_TREND_DAYS, MOOD_LABELS } from './constants'
import { MoodEdit } from './EditSheets'
import { averageMood, describeImpact, tagMoodImpact } from './health.logic'
import { HistoryList } from './HistoryList'
import { StatNumber } from './StatNumber'
import { UnlockProgress } from './UnlockProgress'
import { useDeleteWithUndo } from './useDeleteWithUndo'
import { byDateAsc, dayLabel, useLastDays } from './range'

export function MoodTab({ days }: { days: number }) {
  const { from, to } = useLastDays(days)
  const rows = useRowsInRange('moodLogs', from, to)
  const [editing, setEditing] = useState<MoodLog | null>(null)
  const del = useDeleteWithUndo('moodLogs', (r) =>
    upsertForDate('moodLogs', r.date, {
      date: r.date,
      mood: r.mood,
      energy: r.energy,
      tags: r.tags,
      ...(r.note ? { note: r.note } : {}),
    }),
  )
  if (rows === undefined) return <Skeleton className="h-64 w-full" />
  if (rows.length === 0)
    return (
      <EmptyState
        icon={CloudSun}
        title="No mood logged yet"
        description="A quick check-in each day shows what lifts you up."
        action={
          <Link
            to="/"
            className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-ink"
          >
            Log today's mood
          </Link>
        }
      />
    )
  const sorted = byDateAsc(rows)
  const avg = averageMood(rows)
  const impacts = tagMoodImpact(rows)
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Mood over time" level={3} />
        <div className="mb-3 flex gap-6">
          <Stat
            label="Average"
            value={avg === null ? '-' : <StatNumber value={avg} decimals={1} />}
            hint="out of 5"
          />
          <Stat label="Days logged" value={rows.length} />
        </div>
        {rows.length < MIN_TREND_DAYS ? (
          <UnlockProgress count={rows.length} what="your mood trend" />
        ) : (
          <ChartFigure
            summary={`Average mood ${avg?.toFixed(1)} out of 5 across ${plural(rows.length, 'logged day')}.`}
            tableLabel="Mood by day"
            columns={['Day', 'Mood (1 to 5)']}
            rows={sorted.map((r) => [dayLabel(r.date), `${r.mood}, ${MOOD_LABELS[r.mood - 1]}`])}
          >
            <TrendChartLazy
              kind="line"
              color="teal"
              name="Mood"
              domain={[1, 5]}
              data={sorted.map((r) => ({ x: dayLabel(r.date), y: r.mood }))}
            />
          </ChartFigure>
        )}
      </Card>
      <Card>
        <CardHeader title="What shifts your mood" level={3} />
        {impacts.length === 0 ? (
          <p className="text-sm text-ink-muted">
            Use a tag on at least 3 days and we will show how it relates to your mood.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {impacts.map((r) => (
              <li key={r.tag}>{describeImpact(r)}</li>
            ))}
          </ul>
        )}
      </Card>
      <HistoryList
        rows={rows}
        summary={(r) =>
          `${MOOD_LABELS[r.mood - 1]}, energy ${r.energy} of 5${r.tags.length ? `, ${r.tags.join(', ')}` : ''}`
        }
        onEdit={setEditing}
      />
      {editing && <MoodEdit row={editing} onClose={() => setEditing(null)} onDelete={del} />}
    </div>
  )
}
