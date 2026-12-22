import { useMemo } from 'react'
import { useRows, useRowsInRange } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { useSleepTotals } from '@/features/health/useSleepTotals'
import type { AffectsData } from './affects.logic'

/** Every table "What affects what" and the monthly recap read, for one window. `undefined` while loading. */
export function useAffectsData(from: DateKey, to: DateKey): AffectsData | undefined {
  const habits = useRows('habits')
  const habitLogs = useRowsInRange('habitLogs', from, to)
  const moodLogs = useRowsInRange('moodLogs', from, to)
  const sleepLogs = useSleepTotals(from, to)
  const waterLogs = useRowsInRange('waterLogs', from, to)
  const workouts = useRowsInRange('workouts', from, to)
  const expenses = useRowsInRange('expenses', from, to)
  const badHabits = useRows('badHabits')
  const badHabitLogs = useRowsInRange('badHabitLogs', from, to)
  const tasks = useRows('tasks')
  return useMemo(() => {
    if (
      !habits ||
      !habitLogs ||
      !moodLogs ||
      !sleepLogs ||
      !waterLogs ||
      !workouts ||
      !expenses ||
      !badHabits ||
      !badHabitLogs ||
      !tasks
    ) {
      return undefined
    }
    return {
      habits,
      habitLogs,
      moodLogs,
      sleepLogs,
      waterLogs,
      workouts,
      expenses,
      badHabits,
      badHabitLogs,
      tasks,
    }
  }, [
    habits,
    habitLogs,
    moodLogs,
    sleepLogs,
    waterLogs,
    workouts,
    expenses,
    badHabits,
    badHabitLogs,
    tasks,
  ])
}
