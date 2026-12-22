import { useMemo } from 'react'
import { useRowsInRange } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { plural } from '@/ui/plural'
import { Skeleton } from '@/ui/Skeleton'
import { ChartFigure, ScatterLazy } from './ChartFigure'
import { MIN_TREND_DAYS } from './constants'
import { UnlockProgress } from './UnlockProgress'
import { useSleepTotals } from './useSleepTotals'

type Range = { range: { from: DateKey; to: DateKey } }

/** Hours slept against mood. Lives in the Sleep view of Trends. */
export function SleepVsMoodCard({ range }: Range) {
  const sleep = useSleepTotals(range.from, range.to)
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
      ) : points.length < MIN_TREND_DAYS ? (
        <UnlockProgress count={points.length} what="the sleep and mood comparison" />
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
