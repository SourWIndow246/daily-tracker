import { useMemo } from 'react'
import { todayKey } from '@/core/dates'
import { useSettings } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { Skeleton } from '@/ui/Skeleton'
import { clampRange, periodStats, previousRange, weeklyReview } from './insights.logic'
import { useInsightsData } from './useInsightsData'

export function WeeklyReviewCard({ range }: { range: { from: DateKey; to: DateKey } }) {
  const settings = useSettings()
  const effective = useMemo(() => clampRange(range, todayKey()), [range])
  const data = useInsightsData(previousRange(effective).from, effective.to)
  const lines = useMemo(
    () => (data ? weeklyReview(periodStats(effective, data, settings), settings) : null),
    [data, effective, settings],
  )
  return (
    <Card className="h-full">
      <CardHeader level={3} title="Your review" subtitle="In plain words" />
      {lines ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : (
        <Skeleton className="h-24 w-full" />
      )}
    </Card>
  )
}
