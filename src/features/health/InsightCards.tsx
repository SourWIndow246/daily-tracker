import { useMemo } from 'react'
import { useRowsInRange } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { plural } from '@/ui/plural'
import { Skeleton } from '@/ui/Skeleton'
import { ChartFigure, ScatterLazy, TrendChartLazy } from './ChartFigure'
import { averageMood, workoutMinutesByWeek } from './health.logic'
import { byDateAsc, dayLabel } from './range'

type Range = { range: { from: DateKey; to: DateKey } }

function Empty({ text }: { text: string }) {
  return <p className="text-sm text-ink-muted">{text}</p>
}

export function MoodTrendCard({ range }: Range) {
  const rows = useRowsInRange('moodLogs', range.from, range.to)
  return (
    <Card>
      <CardHeader title="Mood trend" level={3} />
      {rows === undefined ? (
        <Skeleton className="h-56 w-full" />
      ) : rows.length === 0 ? (
        <Empty text="Log your mood on the Today page to see a trend." />
      ) : (
        <ChartFigure
          summary={`Average mood ${averageMood(rows)?.toFixed(1)} out of 5 over ${plural(rows.length, 'day')}.`}
          tableLabel="Mood by day"
          columns={['Day', 'Mood (1 to 5)']}
          rows={byDateAsc(rows).map((r) => [dayLabel(r.date), r.mood])}
        >
          <TrendChartLazy
            kind="line"
            color="teal"
            name="Mood"
            domain={[1, 5]}
            data={byDateAsc(rows).map((r) => ({ x: dayLabel(r.date), y: r.mood }))}
          />
        </ChartFigure>
      )}
    </Card>
  )
}

export function SleepVsMoodCard({ range }: Range) {
  const sleep = useRowsInRange('sleepLogs', range.from, range.to)
  const mood = useRowsInRange('moodLogs', range.from, range.to)
  const points = useMemo(() => {
    const moodByDate = new Map((mood ?? []).map((m) => [m.date, m.mood]))
    return (sleep ?? []).flatMap((s) => {
      const m = moodByDate.get(s.date)
      return m === undefined ? [] : [{ x: s.hours, y: m }]
    })
  }, [sleep, mood])
  return (
    <Card>
      <CardHeader title="Sleep and mood" level={3} />
      {sleep === undefined || mood === undefined ? (
        <Skeleton className="h-56 w-full" />
      ) : points.length < 2 ? (
        <Empty text="Log sleep and mood on a few of the same days to compare them." />
      ) : (
        <ChartFigure
          summary={`Each dot is a day: hours slept against mood. ${plural(points.length, 'day')} compared.`}
          tableLabel="Hours slept and mood by day"
          columns={['Hours slept', 'Mood (1 to 5)']}
          rows={points.map((p) => [p.x, p.y])}
        >
          <ScatterLazy points={points} color="violet" xName="Hours slept" yName="Mood" />
        </ChartFigure>
      )}
    </Card>
  )
}

export function WorkoutWeekCard({ range }: Range) {
  const rows = useRowsInRange('workouts', range.from, range.to)
  const { weekStartsOn } = useSettings()
  const weeks = useMemo(() => workoutMinutesByWeek(rows ?? [], weekStartsOn), [rows, weekStartsOn])
  return (
    <Card>
      <CardHeader title="Workout minutes by week" level={3} />
      {rows === undefined ? (
        <Skeleton className="h-56 w-full" />
      ) : weeks.length === 0 ? (
        <Empty text="Log a workout to see your weekly minutes." />
      ) : (
        <ChartFigure
          summary={`${plural(rows.length, 'workout')} across ${plural(weeks.length, 'week')}.`}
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
      )}
    </Card>
  )
}
