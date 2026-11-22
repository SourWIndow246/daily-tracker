import type { DateKey, Habit, HabitLog } from '@/core/types'
import { currentStreak } from '@/features/habits/habits.logic'
import { neutralFor, type PauseSpan } from '@/features/habits/habits.rest'

export interface HabitStreak {
  habit: Habit
  streak: number
  unit: 'day' | 'week'
}

/**
 * Current streaks of active habits, longest first. Weekly streaks sort as 7 days per week.
 * Uses the same rules as a habit's own page (`currentStreak`), including neutral days: rest
 * weekdays, rest-day logs and pauses neither break nor extend a streak.
 */
export function topStreaks(
  habits: Habit[],
  logs: HabitLog[],
  today: DateKey,
  weekStartsOn: 0 | 1,
  limit = 5,
  pauses: readonly PauseSpan[] = [],
): HabitStreak[] {
  const out: HabitStreak[] = []
  for (const habit of habits) {
    if (habit.archived || habit.deletedAt !== null) continue
    const streak = currentStreak(
      habit,
      logs,
      today,
      weekStartsOn,
      neutralFor(habit, logs, pauses),
    )
    if (streak > 0) {
      out.push({ habit, streak, unit: habit.schedule.kind === 'weekly' ? 'week' : 'day' })
    }
  }
  const days = (s: HabitStreak): number => (s.unit === 'week' ? s.streak * 7 : s.streak)
  return out.sort((a, b) => days(b) - days(a)).slice(0, limit)
}
