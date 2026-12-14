import { useForDate } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Skeleton } from '@/ui/Skeleton'
import { StepsCard } from './StepsCard'
import { isNative } from '@/core/platform'
import { todayKey } from '@/core/dates'
import { usePhoneStepStatus } from './phoneSteps'

/**
 * Today's Steps card. Where sync is off and the day has no steps, it renders nothing (the grid
 * hides the empty slot), so a disconnected phone only shows days that have data.
 */
export function StepsWidget({ date }: { date: DateKey }) {
  const row = useForDate('stepLogs', date)
  const { stepsGoal, healthConnect } = useSettings()
  const phone = usePhoneStepStatus()
  // useForDate keeps the previous day's row until the new query resolves: that is still loading.
  if (row === undefined || (row && row.date !== date)) return <Skeleton className="h-20 w-full" />
  const syncing = isNative() && healthConnect.enabled && healthConnect.steps
  const counting =
    typeof phone === 'object' && phone.available && phone.enabled && date === todayKey()
  if (!row && !syncing && !counting) return null
  return <StepsCard steps={row?.steps ?? (counting ? 0 : null)} goal={stepsGoal} date={date} />
}
