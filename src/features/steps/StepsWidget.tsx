import { useForDate } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Skeleton } from '@/ui/Skeleton'
import { StepsCard } from './StepsCard'

/**
 * Today's Steps card. Where sync is off and the day has no steps, it renders nothing (the grid
 * hides the empty slot), so a disconnected phone only shows days that have data.
 */
export function StepsWidget({ date }: { date: DateKey }) {
  const row = useForDate('stepLogs', date)
  const { stepsGoal, healthConnect } = useSettings()
  if (row === undefined) return <Skeleton className="h-20 w-full" />
  const syncing = healthConnect.enabled && healthConnect.steps
  if (!row && !syncing) return null
  return <StepsCard steps={row ? row.steps : null} goal={stepsGoal} />
}
