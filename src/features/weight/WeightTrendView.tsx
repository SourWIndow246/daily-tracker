import { useMemo } from 'react'
import { Scale } from 'lucide-react'
import { todayKey } from '@/core/dates'
import { useRows } from '@/core/repo'
import { useSettings } from '@/core/settings'
import { LinkButton } from '@/features/money/LinkButton'
import { Card, CardHeader } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { Skeleton } from '@/ui/Skeleton'
import { Stat } from '@/ui/Stat'
import { formatDelta, formatWeight } from './units'
import { changeOver, dailyWeights } from './weight.logic'

/** The Weight view inside Trends: the headline numbers, with a link to the full Weight screen. */
export function WeightTrendView() {
  const rows = useRows('weightLogs')
  const { weightUnit } = useSettings()
  const daily = useMemo(() => dailyWeights(rows ?? []), [rows])
  if (rows === undefined) return <Skeleton className="mt-4 h-40 w-full" />

  const latest = daily[daily.length - 1]
  const change = changeOver(daily, todayKey())
  return (
    <Card className="mt-4">
      <CardHeader title="Weight" level={3} />
      {latest ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <Stat label="Latest" value={formatWeight(latest.kg, weightUnit)} />
            <Stat
              label="Change vs 7 days ago"
              value={change ? formatDelta(change.deltaKg, weightUnit) : 'Not enough data'}
            />
          </div>
          <LinkButton to="/weight" className="self-start">
            Open Weight
          </LinkButton>
        </div>
      ) : (
        <EmptyState
          icon={Scale}
          title="No weight logged yet"
          description="Log a weigh-in or import your history to see the trend."
          action={<LinkButton to="/weight">Open Weight</LinkButton>}
        />
      )}
    </Card>
  )
}
