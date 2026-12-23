import { addDays, rangeKeys, toKey, weekRange } from '@/core/dates'
import type { DateKey, Habit, HabitLog } from '@/core/types'
import { noneNeutral, weekStartOf, weekTarget, type IsNeutral } from './habits.rest'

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

/** Earliest done day, the point past which walking back can never find more streak. */
const earliest = (done: Set<DateKey>): DateKey | null => {
  let min: DateKey | null = null
  for (const d of done) if (min === null || d < min) min = d
  return min
}

/** Weekly facts shared by the streak and rate code: the (scaled) target and whether it was met. */
function weekFacts(
  schedule: { timesPerWeek: number },
  counts: Map<DateKey, number>,
  isNeutral: IsNeutral,
) {
  const target = (w: DateKey): number => weekTarget(schedule.timesPerWeek, w, isNeutral)
  return {
    /** Met the week's target. A neutral week (target 0) is not "met": it is skipped over. */
    met: (w: DateKey): boolean => {
      const t = target(w)
      return t > 0 && (counts.get(w) ?? 0) >= t
    },
    neutral: (w: DateKey): boolean => target(w) === 0,
  }
}

/**
 * Consecutive days (daily) or weeks meeting the target (weekly), ending now.
 * An unfinished today / current week does not break the streak. Neutral days (rest weekday,
 * skipped, paused) are stepped over: they neither break nor extend it. A neutral week is skipped
 * the same way; a week with paused days has a proportionally smaller target.
 */
export function currentStreak(
  habit: HabitLike,
  logs: readonly HabitLog[],
  today: DateKey,
  weekStartsOn: WeekStart,
  isNeutral: IsNeutral = noneNeutral,
): number {
  const done = doneDates(habit.id, logs)
  const first = earliest(done)
  if (first === null) return 0
  const { schedule } = habit
  let count = 0
  if (schedule.kind === 'daily') {
    // Today unfinished does not break the streak: start from yesterday.
    let day = done.has(today) ? today : addDays(today, -1)
    while (day >= first) {
      if (done.has(day)) count += 1
      else if (!isNeutral(day)) break
      day = addDays(day, -1)
    }
    return count
  }
  const facts = weekFacts(schedule, weekCounts(done, weekStartsOn), isNeutral)
  const thisWeek = weekStartOf(today, weekStartsOn)
  const firstWeek = weekStartOf(first, weekStartsOn)
  let week = facts.met(thisWeek) ? thisWeek : addDays(thisWeek, -7)
  while (week >= firstWeek) {
    if (facts.met(week)) count += 1
    else if (!facts.neutral(week)) break
    week = addDays(week, -7)
  }
  return count
}

/** Longest run of consecutive days (daily) or target-meeting weeks (weekly) ever. */
export function bestStreak(
  habit: HabitLike,
  logs: readonly HabitLog[],
  weekStartsOn: WeekStart,
  isNeutral: IsNeutral = noneNeutral,
): number {
  const done = doneDates(habit.id, logs)
  const { schedule } = habit
  let keys: DateKey[]
  let gap: number
  let stepNeutral: (k: DateKey) => boolean
  if (schedule.kind === 'daily') {
    keys = [...done]
    gap = 1
    stepNeutral = isNeutral
  } else {
    const counts = weekCounts(done, weekStartsOn)
    const facts = weekFacts(schedule, counts, isNeutral)
    keys = [...counts.keys()].filter(facts.met)
    gap = 7
    stepNeutral = facts.neutral
  }
  keys.sort()
  // Consecutive when every step strictly between the two is neutral.
  const bridged = (a: DateKey, b: DateKey): boolean => {
    for (let k = addDays(a, gap); k < b; k = addDays(k, gap)) if (!stepNeutral(k)) return false
    return true
  }
  let best = 0
  let run = 0
  let prev: DateKey | null = null
  for (const k of keys) {
    run = prev !== null && bridged(prev, k) ? run + 1 : 1
    best = Math.max(best, run)
    prev = k
  }
  return best
}

/**
 * Share (0..1) of expected completions achieved in the inclusive range. Days before the habit
 * existed are not counted, and neither are neutral days (rest, skipped, paused) unless the habit
 * was done on them. Weekly habits are judged by whole weeks against their (scaled) target: a week
 * only partly in the range, or still running, counts once its target is met, and a neutral week is
 * left out. Null when nothing was expected.
 */
export function completionRate(
  habit: HabitLike,
  logs: readonly HabitLog[],
  from: DateKey,
  to: DateKey,
  weekStartsOn: WeekStart = 1,
  isNeutral: IsNeutral = noneNeutral,
): number | null {
  const created = toKey(new Date(habit.createdAt))
  const start = from > created ? from : created
  const days = rangeKeys(start, to)
  if (days.length === 0) return null
  const done = doneDates(habit.id, logs)
  const { schedule } = habit
  if (schedule.kind === 'daily') {
    const expected = days.filter((d) => done.has(d) || !isNeutral(d))
    if (expected.length === 0) return null
    return expected.filter((d) => done.has(d)).length / expected.length
  }
  let achieved = 0
  let expected = 0
  for (let w = weekStartOf(start, weekStartsOn); w <= to; w = addDays(w, 7)) {
    const t = weekTarget(schedule.timesPerWeek, w, isNeutral)
    const c = rangeKeys(w, addDays(w, 6)).filter((d) => done.has(d)).length
    const whole = created <= w && addDays(w, 6) <= to
    if (!whole && c < t) continue
    achieved += Math.min(c, t)
    expected += t
  }
  return expected === 0 ? null : achieved / expected
}

/**
 * Whether the habit should be offered on `date`. `logsThisWeek` are the habit's logs in the same
 * week as `date`. A day that already has a done log always shows, so it can be un-done. A neutral
 * day (rest, skipped, paused) is not due; a weekly habit's target is scaled to the week's active
 * days.
 */
export function isDueOn(
  habit: HabitLike,
  date: DateKey,
  logsThisWeek: readonly HabitLog[],
  isNeutral: IsNeutral = noneNeutral,
  weekStartsOn: WeekStart = 1,
): boolean {
  if (habit.archived) return false
  const done = doneDates(habit.id, logsThisWeek)
  if (done.has(date)) return true
  if (date < toKey(new Date(habit.createdAt))) return false
  if (isNeutral(date)) return false
  if (habit.schedule.kind === 'daily') return true
  const week = weekStartOf(date, weekStartsOn)
  return done.size < weekTarget(habit.schedule.timesPerWeek, week, isNeutral)
}

export interface WeekProgress {
  /** Distinct days this week the habit was done. */
  count: number
  /** Target completions per week (1 for daily habits); scaled down for neutral days. */
  target: number
  /** Count has reached the target. */
  met: boolean
  /** Done on `date` itself. */
  doneToday: boolean
  /** A weekly habit whose whole week is neutral (nothing expected). */
  neutral: boolean
}

/** How a habit stands in the week containing `date` (respects the week start). */
export function weekProgress(
  habit: Pick<Habit, 'id' | 'schedule'>,
  logs: readonly HabitLog[],
  date: DateKey,
  weekStartsOn: WeekStart,
  isNeutral: IsNeutral = noneNeutral,
): WeekProgress {
  const { from, to } = weekRange(date, weekStartsOn)
  const done = doneDates(habit.id, logs)
  let count = 0
  for (const d of done) if (d >= from && d <= to) count += 1
  const { schedule } = habit
  const target = schedule.kind === 'weekly' ? weekTarget(schedule.timesPerWeek, from, isNeutral) : 1
  const neutral = schedule.kind === 'weekly' && target === 0
  return { count, target, met: !neutral && count >= target, doneToday: done.has(date), neutral }
}

/** "1 of 2 this week" / "Done for the week" style label. */
export const weekProgressText = (p: Pick<WeekProgress, 'count' | 'target'>): string =>
  p.target === 0 ? 'Paused this week' : `${Math.min(p.count, p.target)} of ${p.target} this week`

export interface RecentDay {
  date: DateKey
  done: boolean
  /** A rest, skipped or paused day (not done): neither a miss nor a hit. */
  neutral: boolean
}

/** The last `n` days ending at `date` (oldest first) with whether the habit was done each day. */
export function recentDays(
  habitId: string,
  logs: readonly HabitLog[],
  date: DateKey,
  n = 7,
  isNeutral: IsNeutral = noneNeutral,
): RecentDay[] {
  const done = doneDates(habitId, logs)
  return rangeKeys(addDays(date, -(n - 1)), date).map((d) => ({
    date: d,
    done: done.has(d),
    neutral: !done.has(d) && isNeutral(d),
  }))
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
