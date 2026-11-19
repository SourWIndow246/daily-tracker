import { useMemo } from 'react'
import { weekRange } from '@/core/dates'
import { useSettings } from '@/core/settings'
import type { DateKey, Habit, HabitLog } from '@/core/types'
import { currentStreak, isDueOn } from './habits.logic'
import { useHabitLogs, useHabits } from './habits.data'

export interface DueHabit {
  habit: Habit
  done: boolean
  streak: number
}

/** Habits to show on `date` with their done state and streak; `undefined` while loading. */
export function useDueHabits(
  date: DateKey,
): { due: DueHabit[]; habits: Habit[]; logs: HabitLog[] } | undefined {
  const { weekStartsOn } = useSettings()
  const habits = useHabits()
  const logs = useHabitLogs()
  return useMemo(() => {
    if (!habits || !logs) return undefined
    const { from, to } = weekRange(date, weekStartsOn)
    const due = habits
      .filter((h) => {
        const week = logs.filter((l) => l.habitId === h.id && l.date >= from && l.date <= to)
        return isDueOn(h, date, week)
      })
      .map((h) => ({
        habit: h,
        done: logs.some((l) => l.habitId === h.id && l.date === date && l.done),
        streak: currentStreak(h, logs, date, weekStartsOn),
      }))
    return { due, habits, logs }
  }, [habits, logs, date, weekStartsOn])
}
