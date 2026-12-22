import { useMemo } from 'react'
import { useRows, useRowsInRange } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { useSleepTotals } from '@/features/health/useSleepTotals'
import type { InsightData } from './insights.logic'

/**
 * Every table the insights read, for one date window. `undefined` while any table is loading.
 * Habits are not dated, so they are always loaded in full.
 */
export function useInsightsData(from: DateKey, to: DateKey): InsightData | undefined {
  const habits = useRows('habits')
  const pauses = useRows('pauses')
  const habitLogs = useRowsInRange('habitLogs', from, to)
  const moodLogs = useRowsInRange('moodLogs', from, to)
  const sleepLogs = useSleepTotals(from, to)
  const waterLogs = useRowsInRange('waterLogs', from, to)
  const workouts = useRowsInRange('workouts', from, to)
  const expenses = useRowsInRange('expenses', from, to)

  return useMemo(() => {
    if (
      !habits ||
      !pauses ||
      !habitLogs ||
      !moodLogs ||
      !sleepLogs ||
      !waterLogs ||
      !workouts ||
      !expenses
    ) {
      return undefined
    }
    return { habits, pauses, habitLogs, moodLogs, sleepLogs, waterLogs, workouts, expenses }
  }, [habits, pauses, habitLogs, moodLogs, sleepLogs, waterLogs, workouts, expenses])
}
