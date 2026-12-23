import { useForDate } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Skeleton } from '@/ui/Skeleton'
import { StepsCard } from './StepsCard'

/**
 * Today's Steps card. The phone counts the steps and sync brings them here, so a day without any
 * renders nothing (the grid hides the empty slot).
 */
export function StepsWidget({ date }: { date: DateKey }) {
  const row = useForDate('stepLogs', date)
  const { stepsGoal } = useSettings()
  // useForDate keeps the previous day's row until the new query resolves: that is still loading.
  if (row === undefined || (row && row.date !== date)) return <Skeleton className="h-20 w-full" />
  if (!row) return null
  return <StepsCard steps={row.steps} goal={stepsGoal} date={date} />
}
