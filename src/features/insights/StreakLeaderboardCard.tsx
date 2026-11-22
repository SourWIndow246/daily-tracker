import { useMemo } from 'react'
import { addDays, todayKey } from '@/core/dates'
import { useSettings } from '@/core/settings'
import { Card, CardHeader } from '@/ui/Card'
import { ColorDot } from '@/ui/ColorDot'
import { EmptyState } from '@/ui/EmptyState'
import { Skeleton } from '@/ui/Skeleton'
import { topStreaks } from './streaks'
import { useInsightsData } from './useInsightsData'

const LOOKBACK_DAYS = 400

/** Top five current habit streaks. Independent of the page's date range. */
export function StreakLeaderboardCard() {
  const settings = useSettings()
  const today = todayKey()
  const data = useInsightsData(addDays(today, -LOOKBACK_DAYS), today)
  const streaks = useMemo(
    () =>
      data
        ? topStreaks(data.habits, data.habitLogs, today, settings.weekStartsOn, 5, data.pauses)
        : null,
    [data, today, settings.weekStartsOn],
  )
  return (
    <Card className="h-full">
      <CardHeader
        level={3}
        title="Longest streaks"
        subtitle="Habits you are keeping up right now"
      />
      {streaks === null ? (
        <Skeleton className="h-24 w-full" />
      ) : streaks.length === 0 ? (
        <EmptyState
          title="No streaks yet"
          description="Complete a habit two days in a row and it will show up here."
        />
      ) : (
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {streaks.map(({ habit, streak, unit }, i) => (
            <li key={habit.id} className="flex items-start gap-3">
              <span className="tabular w-5 shrink-0 text-sm text-ink-muted">{i + 1}</span>
              <ColorDot color={habit.color} />
              <span className="min-w-0 flex-1 break-words">{habit.name}</span>
              <span className="tabular shrink-0 text-sm">
                {streak} {unit}
                {streak === 1 ? '' : 's'}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}
