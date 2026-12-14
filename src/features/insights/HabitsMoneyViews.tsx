import { useMemo } from 'react'
import { useSettings } from '@/core/settings'
import { ChartFigure, TrendChartLazy } from '@/features/health/ChartFigure'
import { MIN_TREND_DAYS } from '@/features/health/constants'
import { dayLabel } from '@/features/health/range'
import { StatNumber } from '@/features/health/StatNumber'
import { UnlockProgress } from '@/features/health/UnlockProgress'
import { Card, CardHeader } from '@/ui/Card'
import { Skeleton } from '@/ui/Skeleton'
import { Stat } from '@/ui/Stat'
import { periodStats, type DateRange } from './insights.logic'
import { StreakLeaderboardCard } from './StreakLeaderboardCard'
import { habitCompletionByDay } from './trends.logic'
import { useInsightsData } from './useInsightsData'

export function HabitsView({ range }: { range: DateRange }) {
  const settings = useSettings()
  const data = useInsightsData(range.from, range.to)
  const days = useMemo(
    () => (data ? habitCompletionByDay(range, data, settings) : null),
    [data, range, settings],
  )
  const stats = useMemo(
    () => (data ? periodStats(range, data, settings) : null),
    [data, range, settings],
  )
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Habit completion" level={3} />
        {days === null || stats === null ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <>
            <div className="mb-3">
              <Stat
                label="Average"
                value={
                  stats.habitCompletion === null ? (
                    '-'
                  ) : (
                    <StatNumber value={stats.habitCompletion * 100} suffix="%" />
                  )
                }
                hint="of daily habits done"
              />
            </div>
            {days.length < MIN_TREND_DAYS ? (
              <UnlockProgress count={days.length} what="your habit trend" />
            ) : (
              <ChartFigure
                summary={`Daily habit completion over ${days.length} days.`}
                tableLabel="Habit completion by day"
                columns={['Day', 'Percent done']}
                rows={days.map((d) => [dayLabel(d.date), d.value])}
              >
                <TrendChartLazy
                  kind="bar"
                  color="teal"
                  name="Done %"
                  domain={[0, 100]}
                  data={days.map((d) => ({ x: dayLabel(d.date), y: d.value }))}
                />
              </ChartFigure>
            )}
          </>
        )}
      </Card>
      <StreakLeaderboardCard />
    </div>
  )
}

export { MoneyTrends as MoneyView } from './MoneyTrends'
