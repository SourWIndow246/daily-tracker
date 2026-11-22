import { addDays, rangeKeys, weekRange } from '@/core/dates'
import type { DateKey, Habit, HabitLog } from '@/core/types'

/**
 * Neutral days: planned rest weekdays, one-off "rest day" logs and pauses.
 *
 * A neutral day is not due: it neither breaks nor extends a streak and is left out of completion
 * rate denominators. Doing the habit anyway on a neutral day still counts as done (and extends the
 * streak): a done log always wins over a neutral day, so `isNeutral` is false for it.
 *
 * Weekly habits: neutral days (pauses and one-off rests; rest weekdays are for daily habits only)
 * shrink the week's target to `ceil(target * activeDays / 7)`. A week with no active days is
 * neutral as a whole.
 *
 * Local shapes: these match the fields added to the data model (`Habit.restDays`,
 * `HabitLog.skipped`, the `pauses` table) so the rules stay pure and independent of storage.
 */

/** Week start used by the streak and rate code. */
export type WeekStart = 0 | 1

/** Whether a calendar day is neutral for one habit (never true on a day the habit was done). */
export type IsNeutral = (date: DateKey) => boolean

/** Nothing is neutral. */
export const noneNeutral: IsNeutral = () => false

/** A pause: every day in [from, until] is neutral for all habits; `until` null = still paused. */
export interface PauseSpan {
  /** Optional label, e.g. Holiday. */
  note?: string
  id?: string
  from: DateKey
  until: DateKey | null
  deletedAt?: number | null
}

export type RestHabit = Pick<Habit, 'id' | 'schedule'> & { restDays?: readonly number[] }
export type RestLog = Pick<HabitLog, 'habitId' | 'date' | 'done'> &
  Partial<Pick<HabitLog, 'deletedAt'>> & { skipped?: boolean }

export type RestReason = 'paused' | 'skipped' | 'rest-day'

const livePauses = (pauses: readonly PauseSpan[]): PauseSpan[] =>
  pauses.filter((p) => p.deletedAt === null || p.deletedAt === undefined)

/** Whether any live pause covers the day. */
export function isPausedOn(pauses: readonly PauseSpan[], date: DateKey): boolean {
  return livePauses(pauses).some((p) => date >= p.from && (p.until === null || date <= p.until))
}

/** The live pause covering the day (the one running longest), or null. */
export function pauseOn(pauses: readonly PauseSpan[], date: DateKey): PauseSpan | null {
  const hits = livePauses(pauses).filter(
    (p) => date >= p.from && (p.until === null || date <= p.until),
  )
  if (hits.length === 0) return null
  return hits.reduce((a, b) =>
    a.until === null ? a : b.until === null ? b : a.until >= b.until ? a : b,
  )
}

/** Weekday (0 = Sunday .. 6 = Saturday) of a date key, without going through UTC. */
export function weekdayOf(date: DateKey): number {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).getDay()
}

/** Planned rest weekday: only daily habits have rest days. */
export function isRestWeekday(habit: RestHabit, date: DateKey): boolean {
  return habit.schedule.kind === 'daily' && (habit.restDays ?? []).includes(weekdayOf(date))
}

const liveLog = (l: RestLog): boolean => l.deletedAt === null || l.deletedAt === undefined

function datesWhere(habitId: string, logs: readonly RestLog[], pick: (l: RestLog) => boolean) {
  const out = new Set<DateKey>()
  for (const l of logs) if (l.habitId === habitId && liveLog(l) && pick(l)) out.add(l.date)
  return out
}

/** Days with an ad-hoc rest day for this habit (a done log on the same day overrides it). */
export function skippedDates(habitId: string, logs: readonly RestLog[]): Set<DateKey> {
  const done = datesWhere(habitId, logs, (l) => l.done)
  const skipped = datesWhere(habitId, logs, (l) => l.skipped === true)
  for (const d of done) skipped.delete(d)
  return skipped
}

/** Why the habit rests on the day, or null when it is a normal (or already done) day. */
export function restReason(
  habit: RestHabit,
  date: DateKey,
  logs: readonly RestLog[],
  pauses: readonly PauseSpan[],
): RestReason | null {
  const done = datesWhere(habit.id, logs, (l) => l.done)
  if (done.has(date)) return null
  if (isPausedOn(pauses, date)) return 'paused'
  if (skippedDates(habit.id, logs).has(date)) return 'skipped'
  if (isRestWeekday(habit, date)) return 'rest-day'
  return null
}

/**
 * The neutral-day predicate for one habit. Builds its lookups once, so it is cheap to call for a
 * whole year of days.
 */
export function neutralFor(
  habit: RestHabit,
  logs: readonly RestLog[],
  pauses: readonly PauseSpan[] = [],
): IsNeutral {
  const done = datesWhere(habit.id, logs, (l) => l.done)
  const skipped = skippedDates(habit.id, logs)
  const spans = livePauses(pauses)
  const rest = habit.schedule.kind === 'daily' ? new Set(habit.restDays ?? []) : null
  return (date) => {
    if (done.has(date)) return false
    if (skipped.has(date)) return true
    if (rest?.has(weekdayOf(date))) return true
    return spans.some((p) => date >= p.from && (p.until === null || date <= p.until))
  }
}

/** Days of the week starting at `weekStart` that are not neutral. */
export function activeDaysInWeek(weekStart: DateKey, isNeutral: IsNeutral): number {
  let n = 0
  for (let i = 0; i < 7; i++) if (!isNeutral(addDays(weekStart, i))) n += 1
  return n
}

/** Weekly target scaled to the week's active days: `ceil(target * active / 7)`, 0 when none. */
export function scaledTarget(target: number, activeDays: number): number {
  if (activeDays <= 0) return 0
  const t = Math.max(1, target)
  return Math.min(activeDays, Math.ceil((t * activeDays) / 7))
}

/** The target for the week starting at `weekStart` after neutral days; 0 means a neutral week. */
export function weekTarget(target: number, weekStart: DateKey, isNeutral: IsNeutral): number {
  return scaledTarget(target, activeDaysInWeek(weekStart, isNeutral))
}

/** First day of the week containing `date`. */
export const weekStartOf = (date: DateKey, wso: WeekStart): DateKey => weekRange(date, wso).from

/** Days in the inclusive range that are neutral for the habit (for calendars and heatmaps). */
export function neutralDaysIn(
  habit: RestHabit,
  logs: readonly RestLog[],
  pauses: readonly PauseSpan[],
  from: DateKey,
  to: DateKey,
): DateKey[] {
  const isNeutral = neutralFor(habit, logs, pauses)
  return rangeKeys(from, to).filter(isNeutral)
}

/** Days in the range covered by a live pause, clamped to `to` for an open-ended one. */
export function pausedDaysIn(
  pauses: readonly PauseSpan[],
  from: DateKey,
  to: DateKey,
): Set<DateKey> {
  const out = new Set<DateKey>()
  for (const p of livePauses(pauses)) {
    const a = p.from > from ? p.from : from
    const b = p.until === null || p.until > to ? to : p.until
    if (a <= b) for (const d of rangeKeys(a, b)) out.add(d)
  }
  return out
}

/** A habit's planned rest weekdays (daily habits only; empty otherwise). */
export function restDaysOf(habit: RestHabit): readonly number[] {
  return habit.schedule.kind === 'daily' ? (habit.restDays ?? []) : []
}

/** Whether a log is a one-off rest day (done wins: a done log is never a rest day). */
export const isRestLog = (l: RestLog): boolean => l.skipped === true && !l.done

/** "28 Nov": the en-IN short date used for pauses. */
export function shortDate(date: DateKey): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })
}

/** "Paused until 28 Nov" / "Paused until you resume". */
export function pauseLabel(p: Pick<PauseSpan, 'until'>): string {
  return p.until === null ? 'Paused until you resume' : `Paused until ${shortDate(p.until)}`
}

/**
 * Resuming ends the pause today: today becomes a normal day again. A pause that only started today
 * (or later) has nothing left to keep, so it is deleted; otherwise it ends yesterday.
 */
export function resumeOutcome(
  pause: Pick<PauseSpan, 'from'>,
  today: DateKey,
): { kind: 'delete' } | { kind: 'end'; until: DateKey } {
  if (pause.from >= today) return { kind: 'delete' }
  return { kind: 'end', until: addDays(today, -1) }
}
