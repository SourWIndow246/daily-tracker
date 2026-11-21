import { format } from 'date-fns'
import { addDays, fromKey, rangeKeys } from '@/core/dates'
import type { BadHabit, BadHabitLog, DateKey } from '@/core/types'

/** How many past days (besides today) can be logged. */
export const LOG_BACK_DAYS = 7
/** Length of the dot strip and of the "clean days" count. */
export const STRIP_DAYS = 30

/** Dates the person marked clean for one habit, from any pile of logs (twins and other habits are fine). */
export function cleanDates(logs: readonly BadHabitLog[], badHabitId: string): Set<DateKey> {
  const out = new Set<DateKey>()
  for (const l of logs) if (l.badHabitId === badHabitId && l.clean) out.add(l.date)
  return out
}

/**
 * Consecutive clean days ending today. A day that is not logged yet does not break the run, so when
 * today is still open the run may end yesterday; two open days in a row end it.
 */
export function currentStreak(clean: ReadonlySet<DateKey>, today: DateKey): number {
  let day = clean.has(today) ? today : addDays(today, -1)
  let n = 0
  while (clean.has(day)) {
    n++
    day = addDays(day, -1)
  }
  return n
}

/** Longest run of consecutive clean days up to and including `today` (later dates are ignored). */
export function bestStreak(clean: ReadonlySet<DateKey>, today: DateKey): number {
  const days = [...clean].filter((d) => d <= today).sort()
  let best = 0
  let run = 0
  let prev: DateKey | null = null
  for (const d of days) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1
    if (run > best) best = run
    prev = d
  }
  return best
}

export interface StripDay {
  date: DateKey
  clean: boolean
}

/** The last `days` days oldest to newest, ending today. */
export function recentDays(
  clean: ReadonlySet<DateKey>,
  today: DateKey,
  days = STRIP_DAYS,
): StripDay[] {
  return rangeKeys(addDays(today, -(days - 1)), today).map((date) => ({
    date,
    clean: clean.has(date),
  }))
}

export const cleanInLast = (clean: ReadonlySet<DateKey>, today: DateKey, days = STRIP_DAYS) =>
  recentDays(clean, today, days).filter((d) => d.clean).length

/** Whether a day can be logged: today or up to LOG_BACK_DAYS before it, never the future. */
export function canLogDate(date: DateKey, today: DateKey): boolean {
  return date <= today && date >= addDays(today, -LOG_BACK_DAYS)
}

/** The day the page logs to: the selected day when it can be logged, otherwise today. */
export const logDateFor = (selected: DateKey, today: DateKey): DateKey =>
  canLogDate(selected, today) ? selected : today

/** "today" or "on Tue 4 Nov", for button labels. */
export const dayPhrase = (date: DateKey, today: DateKey): string =>
  date === today ? 'today' : `on ${format(fromKey(date), 'EEE d MMM')}`

/** Today and the previous LOG_BACK_DAYS days, oldest first, for the day row. */
export const loggableDays = (today: DateKey): DateKey[] =>
  rangeKeys(addDays(today, -LOG_BACK_DAYS), today)

export interface BadHabitStats {
  habit: BadHabit
  /** Clean on the day being viewed. */
  clean: boolean
  streak: number
  best: number
  last30: number
  strip: StripDay[]
}

export function statsFor(
  habit: BadHabit,
  logs: readonly BadHabitLog[],
  date: DateKey,
  today: DateKey,
): BadHabitStats {
  const set = cleanDates(logs, habit.id)
  return {
    habit,
    clean: set.has(date),
    streak: currentStreak(set, today),
    best: bestStreak(set, today),
    last30: cleanInLast(set, today),
    strip: recentDays(set, today),
  }
}

/** Ideas shown on the empty state; tapping one fills the name. */
export const SUGGESTIONS: readonly string[] = [
  'Doomscrolling',
  'Late-night snacking',
  'Hitting snooze',
  'Biting nails',
]
