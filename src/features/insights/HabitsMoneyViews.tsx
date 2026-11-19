import { useMemo } from 'react'
import { formatMoney, useSettings } from '@/core/settings'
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
import { habitCompletionByDay, spendByDay } from './trends.logic'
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

export function MoneyView({ range }: { range: DateRange }) {
  const data = useInsightsData(range.from, range.to)
  const days = useMemo(() => (data ? spendByDay(range, data) : null), [data, range])
  if (days === null) return <Skeleton className="h-64 w-full" />
  const total = days.reduce((s, d) => s + d.value, 0)
  return (
    <Card>
      <CardHeader title="Spending" level={3} />
      <div className="mb-3 flex gap-6">
        <Stat label="Spent" value={<StatNumber value={total} format={formatMoney} />} />
        <Stat label="Days with spending" value={days.length} />
      </div>
      {days.length < MIN_TREND_DAYS ? (
        <UnlockProgress count={days.length} what="your spending trend" />
      ) : (
        <ChartFigure
          summary={`You spent ${formatMoney(total)} across ${days.length} days.`}
          tableLabel="Spending by day"
          columns={['Day', 'Spent']}
          rows={days.map((d) => [dayLabel(d.date), formatMoney(d.value)])}
        >
          <TrendChartLazy
            kind="bar"
            color="orange"
            name="Spent"
            data={days.map((d) => ({ x: dayLabel(d.date), y: Math.round(d.value) / 100 }))}
          />
        </ChartFigure>
      )}
    </Card>
  )
}
