import { useMemo } from 'react'
import { weekRange } from '@/core/dates'
import { useSettings } from '@/core/settings'
import type { DateKey, Habit, HabitLog } from '@/core/types'
import {
  currentStreak,
  isDueOn,
  recentDays,
  weekProgress,
  type RecentDay,
  type WeekProgress,
} from './habits.logic'
import { useHabitLogs, useHabits } from './habits.data'
import { countOnDay } from './habits.count'

/**
 * The habits to offer on `date`, in the order given. The one rule behind the Today list and the
 * Android home-screen widget (src/app/widgetSync.ts), so they can never disagree.
 */
export function selectDueHabits(
  habits: readonly Habit[],
  logs: readonly HabitLog[],
  date: DateKey,
  weekStartsOn: 0 | 1,
): Habit[] {
  const { from, to } = weekRange(date, weekStartsOn)
  return habits.filter((h) => {
    const week = logs.filter((l) => l.habitId === h.id && l.date >= from && l.date <= to)
    return isDueOn(h, date, week)
  })
}

export interface DueHabit {
  habit: Habit
  done: boolean
  /** Progress today for a count habit (0 for ordinary ones). */
  count: number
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
    const due = selectDueHabits(habits, logs, date, weekStartsOn).map((h) => ({
      habit: h,
      done: logs.some((l) => l.habitId === h.id && l.date === date && l.done),
      count: countOnDay(h, logs, date),
      streak: currentStreak(h, logs, date, weekStartsOn),
    }))
    return { due, habits, logs }
  }, [habits, logs, date, weekStartsOn])
}

export interface BoardHabit extends DueHabit {
  /** Whether it is on the to-do list for the day (counts towards progress). */
  due: boolean
  /** Last 7 days ending at the viewed day. */
  week: RecentDay[]
  /** Completions so far in the calendar week of the viewed day, against the weekly target. */
  progress: WeekProgress
}

/** Every active habit with the day's state, streak and 7-day strip, plus archived ones. */
export function useHabitBoard(
  date: DateKey,
): { active: BoardHabit[]; archived: Habit[]; logs: HabitLog[] } | undefined {
  const { weekStartsOn } = useSettings()
  const habits = useHabits()
  const logs = useHabitLogs()
  return useMemo(() => {
    if (!habits || !logs) return undefined
    const { from, to } = weekRange(date, weekStartsOn)
    const active = habits
      .filter((h) => !h.archived)
      .map((h) => {
        const week = logs.filter((l) => l.habitId === h.id && l.date >= from && l.date <= to)
        return {
          habit: h,
          due: isDueOn(h, date, week),
          done: logs.some((l) => l.habitId === h.id && l.date === date && l.done),
          count: countOnDay(h, logs, date),
          streak: currentStreak(h, logs, date, weekStartsOn),
          week: recentDays(h.id, logs, date, 7),
          progress: weekProgress(h, logs, date, weekStartsOn),
        }
      })
    return { active, archived: habits.filter((h) => h.archived), logs }
  }, [habits, logs, date, weekStartsOn])
}
