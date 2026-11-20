import { addDays, rangeKeys, toKey, weekRange } from '@/core/dates'
import type { DateKey, Habit, HabitLog } from '@/core/types'

type WeekStart = 0 | 1
type HabitLike = Pick<Habit, 'id' | 'schedule' | 'archived' | 'createdAt'>

/** Distinct days on which the habit was done; ignores not-done, soft-deleted and other habits' logs. */
function doneDates(habitId: string, logs: readonly HabitLog[]): Set<DateKey> {
  const out = new Set<DateKey>()
  for (const l of logs) {
    if (l.habitId === habitId && l.done && l.deletedAt === null) out.add(l.date)
  }
  return out
}

const weekStartOf = (date: DateKey, wso: WeekStart): DateKey => weekRange(date, wso).from

/** Done-day count per week (keyed by the week's first day). */
function weekCounts(done: Set<DateKey>, wso: WeekStart): Map<DateKey, number> {
  const out = new Map<DateKey, number>()
  for (const d of done) {
    const w = weekStartOf(d, wso)
    out.set(w, (out.get(w) ?? 0) + 1)
  }
  return out
}

export function streakUnit(habit: Pick<Habit, 'schedule'>): 'day' | 'week' {
  return habit.schedule.kind === 'weekly' ? 'week' : 'day'
}

/**
 * Consecutive days (daily) or weeks meeting the target (weekly), ending now.
 * An unfinished today / current week does not break the streak.
 */
export function currentStreak(
  habit: HabitLike,
  logs: readonly HabitLog[],
  today: DateKey,
  weekStartsOn: WeekStart,
): number {
  const done = doneDates(habit.id, logs)
  const { schedule } = habit
  let count = 0
  if (schedule.kind === 'daily') {
    let day = done.has(today) ? today : addDays(today, -1)
    while (done.has(day)) {
      count += 1
      day = addDays(day, -1)
    }
    return count
  }
  const counts = weekCounts(done, weekStartsOn)
  const meets = (w: DateKey): boolean => (counts.get(w) ?? 0) >= schedule.timesPerWeek
  const thisWeek = weekStartOf(today, weekStartsOn)
  let week = meets(thisWeek) ? thisWeek : addDays(thisWeek, -7)
  while (meets(week)) {
    count += 1
    week = addDays(week, -7)
  }
  return count
}

/** Longest run of consecutive days (daily) or target-meeting weeks (weekly) ever. */
export function bestStreak(
  habit: HabitLike,
  logs: readonly HabitLog[],
  weekStartsOn: WeekStart,
): number {
  const done = doneDates(habit.id, logs)
  const { schedule } = habit
  let keys: DateKey[]
  let gap: number
  if (schedule.kind === 'daily') {
    keys = [...done]
    gap = 1
  } else {
    const target = schedule.timesPerWeek
    keys = [...weekCounts(done, weekStartsOn)].filter(([, c]) => c >= target).map(([w]) => w)
    gap = 7
  }
  keys.sort()
  let best = 0
  let run = 0
  let prev: DateKey | null = null
  for (const k of keys) {
    run = prev !== null && addDays(prev, gap) === k ? run + 1 : 1
    best = Math.max(best, run)
    prev = k
  }
  return best
}

/**
 * Share (0..1) of expected completions achieved in the inclusive range. Days before the habit
 * existed are not counted. Weekly habits expect `timesPerWeek` per week touched by the range.
 */
export function completionRate(
  habit: HabitLike,
  logs: readonly HabitLog[],
  from: DateKey,
  to: DateKey,
  weekStartsOn: WeekStart = 1,
): number {
  const created = toKey(new Date(habit.createdAt))
  const start = from > created ? from : created
  const days = rangeKeys(start, to)
  if (days.length === 0) return 0
  const done = doneDates(habit.id, logs)
  const { schedule } = habit
  if (schedule.kind === 'daily') {
    return days.filter((d) => done.has(d)).length / days.length
  }
  const perWeek = new Map<DateKey, number>()
  for (const d of days) {
    const w = weekStartOf(d, weekStartsOn)
    perWeek.set(w, (perWeek.get(w) ?? 0) + (done.has(d) ? 1 : 0))
  }
  let achieved = 0
  for (const c of perWeek.values()) achieved += Math.min(c, schedule.timesPerWeek)
  return achieved / (perWeek.size * schedule.timesPerWeek)
}

/**
 * Whether the habit should be offered on `date`. `logsThisWeek` are the habit's logs in the same
 * week as `date`. A day that already has a done log always shows, so it can be un-done.
 */
export function isDueOn(
  habit: HabitLike,
  date: DateKey,
  logsThisWeek: readonly HabitLog[],
): boolean {
  if (habit.archived) return false
  const done = doneDates(habit.id, logsThisWeek)
  if (done.has(date)) return true
  if (date < toKey(new Date(habit.createdAt))) return false
  if (habit.schedule.kind === 'daily') return true
  return done.size < habit.schedule.timesPerWeek
}

export interface WeekProgress {
  /** Distinct days this week the habit was done. */
  count: number
  /** Target completions per week (1 for daily habits, which have no weekly target). */
  target: number
  /** Count has reached the target. */
  met: boolean
  /** Done on `date` itself. */
  doneToday: boolean
}

/** How a habit stands in the week containing `date` (respects the week start). */
export function weekProgress(
  habit: Pick<Habit, 'id' | 'schedule'>,
  logs: readonly HabitLog[],
  date: DateKey,
  weekStartsOn: WeekStart,
): WeekProgress {
  const { from, to } = weekRange(date, weekStartsOn)
  const done = doneDates(habit.id, logs)
  let count = 0
  for (const d of done) if (d >= from && d <= to) count += 1
  const target = habit.schedule.kind === 'weekly' ? habit.schedule.timesPerWeek : 1
  return { count, target, met: count >= target, doneToday: done.has(date) }
}

/** "1 of 2 this week" / "Done for the week" style label. */
export const weekProgressText = (p: Pick<WeekProgress, 'count' | 'target'>): string =>
  `${Math.min(p.count, p.target)} of ${p.target} this week`

export interface RecentDay {
  date: DateKey
  done: boolean
}

/** The last `n` days ending at `date` (oldest first) with whether the habit was done each day. */
export function recentDays(
  habitId: string,
  logs: readonly HabitLog[],
  date: DateKey,
  n = 7,
): RecentDay[] {
  const done = doneDates(habitId, logs)
  return rangeKeys(addDays(date, -(n - 1)), date).map((d) => ({ date: d, done: done.has(d) }))
}

const ICON_HINTS: readonly (readonly [RegExp, string])[] = [
  [/read|book|study/, 'BookOpen'],
  [/run|walk|step|jog/, 'Footprints'],
  [/gym|lift|workout|exercise|train/, 'Dumbbell'],
  [/water|drink|hydrat/, 'Droplets'],
  [/sleep|bed/, 'Bed'],
  [/meditat|breath|calm/, 'Wind'],
  [/bike|cycl/, 'Bike'],
  [/journal|write|diary/, 'Pencil'],
  [/vitamin|pill|medic/, 'Pill'],
  [/music|guitar|piano|sing/, 'Music'],
  [/code|program/, 'Code'],
  [/coffee|tea/, 'Coffee'],
  [/fruit|veg|apple|eat/, 'Apple'],
  [/language|spanish|french|hindi|german/, 'Languages'],
  [/stretch|yoga/, 'Heart'],
]

/** A fitting icon name for a habit name, or undefined when nothing obvious matches. */
export function suggestIcon(name: string): string | undefined {
  const n = name.toLowerCase()
  return ICON_HINTS.find(([re]) => re.test(n))?.[1]
}
