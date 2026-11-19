import { addDays, weekRange } from '@/core/dates'
import type { DateKey, Habit, HabitLog } from '@/core/types'

export interface HabitStreak {
  habit: Habit
  streak: number
  unit: 'day' | 'week'
}

function dailyStreak(done: Set<DateKey>, today: DateKey): number {
  // Today not being done yet does not break the streak.
  let cursor = done.has(today) ? today : addDays(today, -1)
  let n = 0
  while (done.has(cursor)) {
    n++
    cursor = addDays(cursor, -1)
  }
  return n
}

function weeklyStreak(
  done: Set<DateKey>,
  today: DateKey,
  target: number,
  weekStartsOn: 0 | 1,
): number {
  const perWeek = new Map<DateKey, number>()
  for (const d of done) {
    const start = weekRange(d, weekStartsOn).from
    perWeek.set(start, (perWeek.get(start) ?? 0) + 1)
  }
  const met = (start: DateKey): boolean => (perWeek.get(start) ?? 0) >= target
  let start = weekRange(today, weekStartsOn).from
  // The current week may still be in progress: count it only once the target is met.
  if (!met(start)) start = addDays(start, -7)
  let n = 0
  while (met(start)) {
    n++
    start = addDays(start, -7)
  }
  return n
}

/** Current streaks of active habits, longest first. Weekly streaks sort as 7 days per week. */
export function topStreaks(
  habits: Habit[],
  logs: HabitLog[],
  today: DateKey,
  weekStartsOn: 0 | 1,
  limit = 5,
): HabitStreak[] {
  const doneByHabit = new Map<string, Set<DateKey>>()
  for (const l of logs) {
    if (!l.done || l.deletedAt !== null) continue
    const set = doneByHabit.get(l.habitId) ?? new Set<DateKey>()
    set.add(l.date)
    doneByHabit.set(l.habitId, set)
  }
  const out: HabitStreak[] = []
  for (const habit of habits) {
    if (habit.archived || habit.deletedAt !== null) continue
    const done = doneByHabit.get(habit.id) ?? new Set<DateKey>()
    const weekly = habit.schedule.kind === 'weekly'
    const streak =
      habit.schedule.kind === 'weekly'
        ? weeklyStreak(done, today, Math.max(1, habit.schedule.timesPerWeek), weekStartsOn)
        : dailyStreak(done, today)
    if (streak > 0) out.push({ habit, streak, unit: weekly ? 'week' : 'day' })
  }
  const days = (s: HabitStreak): number => (s.unit === 'week' ? s.streak * 7 : s.streak)
  return out.sort((a, b) => days(b) - days(a)).slice(0, limit)
}
