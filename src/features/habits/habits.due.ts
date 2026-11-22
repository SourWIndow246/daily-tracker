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
import { neutralFor, pauseOn, restReason, type PauseSpan, type RestReason } from './habits.rest'
import { usePauses } from './pauses.data'

/**
 * The habits to offer on `date`, in the order given. The one rule behind the Today list and the
 * Android home-screen widget (src/app/widgetSync.ts), so they can never disagree.
 */
export function selectDueHabits(
  habits: readonly Habit[],
  logs: readonly HabitLog[],
  date: DateKey,
  weekStartsOn: 0 | 1,
  pauses: readonly PauseSpan[] = [],
): Habit[] {
  // A pause makes the whole day neutral; rest days and one-off rests drop single habits.
  if (pauseOn(pauses, date)) return []
  const { from, to } = weekRange(date, weekStartsOn)
  return habits.filter((h) => {
    const week = logs.filter((l) => l.habitId === h.id && l.date >= from && l.date <= to)
    return isDueOn(h, date, week, neutralFor(h, logs, pauses), weekStartsOn)
  })
}

export interface DueHabit {
  habit: Habit
  done: boolean
  /** Progress today for a count habit (0 for ordinary ones). */
  count: number
  streak: number
  /**
   * Resting on the day (planned rest weekday or a one-off rest day) and not done: shown quietly
   * as "Rest day" and left out of the day's count. Null for a normal day, or when done anyway.
   */
  rest: Exclude<RestReason, 'paused'> | null
}

/**
 * Habits to show on `date` with their done state and streak; `undefined` while loading.
 * While a pause covers the day `due` is empty and `paused` names the pause.
 */
export function useDueHabits(date: DateKey):
  | {
      due: DueHabit[]
      habits: Habit[]
      logs: HabitLog[]
      paused: PauseSpan | null
    }
  | undefined {
  const { weekStartsOn } = useSettings()
  const habits = useHabits()
  const logs = useHabitLogs()
  const pauses = usePauses()
  return useMemo(() => {
    if (!habits || !logs || !pauses) return undefined
    const paused = pauseOn(pauses, date)
    if (paused) return { due: [], habits, logs, paused }
    const { from, to } = weekRange(date, weekStartsOn)
    const due: DueHabit[] = []
    for (const h of habits) {
      const week = logs.filter((l) => l.habitId === h.id && l.date >= from && l.date <= to)
      const isNeutral = neutralFor(h, logs, pauses)
      const done = logs.some((l) => l.habitId === h.id && l.date === date && l.done)
      const reason = restReason(h, date, logs, pauses)
      const rest = reason === 'paused' ? null : reason
      // A resting habit stays listed (quietly) so the rest day can be undone.
      const listed =
        isDueOn(h, date, week, isNeutral, weekStartsOn) || (rest !== null && !h.archived)
      if (!listed) continue
      due.push({
        habit: h,
        done,
        count: countOnDay(h, logs, date),
        streak: currentStreak(h, logs, date, weekStartsOn, isNeutral),
        rest,
      })
    }
    return { due, habits, logs, paused: null }
  }, [habits, logs, pauses, date, weekStartsOn])
}

export interface BoardHabit extends DueHabit {
  /** Whether it is on the to-do list for the day (counts towards progress). */
  due: boolean
  /** A pause covers the day (and the habit was not done): neutral, like a rest day. */
  paused: boolean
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
  const pauses = usePauses()
  return useMemo(() => {
    if (!habits || !logs || !pauses) return undefined
    const { from, to } = weekRange(date, weekStartsOn)
    const active = habits
      .filter((h) => !h.archived)
      .map((h) => {
        const week = logs.filter((l) => l.habitId === h.id && l.date >= from && l.date <= to)
        const isNeutral = neutralFor(h, logs, pauses)
        const reason = restReason(h, date, logs, pauses)
        return {
          habit: h,
          due: isDueOn(h, date, week, isNeutral, weekStartsOn),
          done: logs.some((l) => l.habitId === h.id && l.date === date && l.done),
          count: countOnDay(h, logs, date),
          streak: currentStreak(h, logs, date, weekStartsOn, isNeutral),
          rest: reason === 'paused' ? null : reason,
          paused: reason === 'paused',
          week: recentDays(h.id, logs, date, 7, isNeutral),
          progress: weekProgress(h, logs, date, weekStartsOn, isNeutral),
        }
      })
    return { active, archived: habits.filter((h) => h.archived), logs }
  }, [habits, logs, pauses, date, weekStartsOn])
}
