import { addDays, rangeKeys, toKey } from '@/core/dates'
import type { DateKey } from '@/core/types'

/**
 * Count-based habits ("Read 20 pages"). Pure logic only; reads and writes live in habits.data.ts.
 * `done` on a log stays the source of truth for streaks and stats and always equals
 * `count >= target`, so none of the existing done-based code needs to know about counts.
 *
 * Shapes are structural (not the core Habit/HabitLog) so they accept rows with or without the
 * optional count fields.
 */
export interface CountHabitLike {
  id: string
  target?: number | undefined
  unit?: string | undefined
}

export interface CountLogLike {
  habitId: string
  date: DateKey
  done: boolean
  count?: number | undefined
  deletedAt?: number | null
}

/** Mirrors the schema: a count habit has a target of 2..100000 (1 would just be a checkbox). */
export const MIN_TARGET = 2
export const MAX_TARGET = 100_000
/** Mirrors the schema cap on a day's count. */
export const MAX_COUNT = 1_000_000
export const MAX_UNIT_LENGTH = 24

export interface CountFields {
  target: number
  unit?: string | undefined
}

/** True for a habit tracked as a number; narrows to one with a `target`. */
export const isCountHabit = <H extends object>(h: H): h is H & CountFields => {
  const t = (h as { target?: unknown }).target
  return typeof t === 'number' && t >= MIN_TARGET
}

/** Whether `count` meets the target; the one place that decides done-ness for a count habit. */
export const isCountDone = (count: number, target: number): boolean => count >= target

export const clampCount = (n: number): number =>
  Math.min(MAX_COUNT, Math.max(0, Math.round(Number.isFinite(n) ? n : 0)))

/**
 * The amount one tap adds: a round number (1, 2, 5, 10, 20, 50 ...) near a twentieth of the target,
 * so it takes about 20 taps or fewer to finish. 20 pages -> 1, 100 -> 5, 8000 -> 200, 10000 -> 500.
 */
export function stepFor(target: number): number {
  const raw = Math.max(1, Math.floor(target / 20))
  const pow = 10 ** Math.floor(Math.log10(raw))
  for (const m of [5, 2, 1]) if (m * pow <= raw) return m * pow
  return 1
}

/** Quick amounts offered in the long-press sheet: the tap step and bigger multiples of it. */
export function quickIncrements(target: number): number[] {
  const step = stepFor(target)
  const out = [step, step * 5, step * 10].filter((n) => n < target || n === step)
  return [...new Set(out)]
}

/** The day's progress: the latest non-deleted log's count, or the full target if only `done` is known. */
export function countOnDay(
  habit: CountHabitLike,
  logs: readonly CountLogLike[],
  date: DateKey,
): number {
  let best = 0
  for (const l of logs) {
    if (l.habitId !== habit.id || l.date !== date || l.deletedAt) continue
    const c = l.count ?? (l.done && habit.target ? habit.target : 0)
    if (c > best) best = c
  }
  return best
}

/** The fields to write for a day's log at `count`. */
export function countPatch(count: number, target: number): { count: number; done: boolean } {
  const c = clampCount(count)
  return { count: c, done: isCountDone(c, target) }
}

const nf = new Intl.NumberFormat('en-IN')
/** 12000 -> "12,000" (Indian grouping for larger numbers). */
export const formatCount = (n: number): string => nf.format(n)

/** "12 / 20 pages" (unit optional). */
export const progressText = (count: number, target: number, unit?: string): string =>
  `${formatCount(count)} / ${formatCount(target)}${unit ? ` ${unit}` : ''}`

/** Screen-reader form: "12 of 20 pages". */
export const progressLabel = (count: number, target: number, unit?: string): string =>
  `${formatCount(count)} of ${formatCount(target)}${unit ? ` ${unit}` : ''}`

export interface CountStats {
  /** Mean per day over the window, counting days with nothing logged as 0. */
  average: number
  /** Highest single-day count, or null when nothing has been logged. */
  best: { date: DateKey; count: number } | null
  /** Days in the window the average is taken over. */
  days: number
}

/**
 * Average per day over the last `windowDays` days ending at `today` (fewer if the habit is newer),
 * and the best day ever. Not-yet-existing days and neutral days (rest days, pauses) do not drag
 * the average down.
 */
export function countStats(
  habit: CountHabitLike & { createdAt: number },
  logs: readonly CountLogLike[],
  today: DateKey,
  windowDays = 30,
  isNeutral: (d: DateKey) => boolean = () => false,
): CountStats {
  const per = new Map<DateKey, number>()
  for (const l of logs) {
    if (l.habitId !== habit.id || l.deletedAt) continue
    const c = l.count ?? (l.done && habit.target ? habit.target : 0)
    if (c > (per.get(l.date) ?? 0)) per.set(l.date, c)
  }
  let best: CountStats['best'] = null
  for (const [date, count] of per) {
    if (count > 0 && (!best || count > best.count || (count === best.count && date > best.date))) {
      best = { date, count }
    }
  }
  const created = toKey(new Date(habit.createdAt))
  const from = addDays(today, -(windowDays - 1))
  const start = from > created ? from : created
  // Rest days and pauses are left out of the average, unless something was logged on them anyway.
  const counted = (start > today ? [] : rangeKeys(start, today)).filter(
    (d) => !isNeutral(d) || (per.get(d) ?? 0) > 0,
  )
  const days = counted.length
  let sum = 0
  for (const d of counted) sum += per.get(d) ?? 0
  return { average: days > 0 ? sum / days : 0, best, days }
}

/** "1,234" for whole numbers, one decimal otherwise ("12.5"). */
export const formatAverage = (n: number): string =>
  Number.isInteger(n) ? formatCount(n) : nf.format(Math.round(n * 10) / 10)

export interface TargetFieldsValue {
  on: boolean
  target: string
  unit: string
}

export type ParsedTarget =
  | { ok: true; target?: number; unit?: string }
  | { ok: false; field: 'target' | 'unit'; error: string }

/** Validate the form fields; when tracking is off both are absent. */
export function parseTargetFields(v: TargetFieldsValue): ParsedTarget {
  if (!v.on) return { ok: true }
  const raw = v.target.replace(/[\s,]/g, '')
  const n = Number(raw)
  if (raw === '' || !Number.isInteger(n) || n < MIN_TARGET || n > MAX_TARGET) {
    return {
      ok: false,
      field: 'target',
      error: `Enter a whole number from ${MIN_TARGET} to ${formatCount(MAX_TARGET)}.`,
    }
  }
  const unit = v.unit.trim()
  if (unit.length > MAX_UNIT_LENGTH) {
    return { ok: false, field: 'unit', error: `Keep the unit to ${MAX_UNIT_LENGTH} characters.` }
  }
  return unit ? { ok: true, target: n, unit } : { ok: true, target: n }
}
