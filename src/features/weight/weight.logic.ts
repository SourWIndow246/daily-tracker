import { addDays, fromKey } from '@/core/dates'
import type { DateKey, WeightLog } from '@/core/types'

export interface DayWeight {
  date: DateKey
  kg: number
  /** The entry the day's value came from. */
  row: WeightLog
}

/** Later in the day wins; rows without a time count as the start of the day; creation order breaks ties. */
function isLater(a: WeightLog, b: WeightLog): boolean {
  const ta = a.time ?? ''
  const tb = b.time ?? ''
  if (ta !== tb) return ta > tb
  if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt
  return a.id > b.id
}

/** One value per day (the latest entry that day), ascending by date. Ignores soft-deleted rows. */
export function dailyWeights(rows: readonly WeightLog[]): DayWeight[] {
  const best = new Map<DateKey, WeightLog>()
  for (const r of rows) {
    if (r.deletedAt !== null) continue
    const cur = best.get(r.date)
    if (!cur || isLater(r, cur)) best.set(r.date, r)
  }
  return [...best.values()]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((row) => ({ date: row.date, kg: row.weightKg, row }))
}

/** Entries newest first (date, then time, then creation), for the list. */
export function newestFirst(rows: readonly WeightLog[]): WeightLog[] {
  return rows
    .filter((r) => r.deletedAt === null)
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : isLater(a, b) ? -1 : 1))
}

/** Whole days between two keys (b - a), DST-safe. */
export function daysBetween(a: DateKey, b: DateKey): number {
  const da = fromKey(a)
  const db = fromKey(b)
  return Math.round(
    (Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) -
      Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) /
      86_400_000,
  )
}

export interface MovingAveragePoint {
  date: DateKey
  kg: number
  /** Mean of the logged days in the window ending on `date` (window includes `date`). */
  avg: number
}

/**
 * Trailing moving average over calendar days: each point averages the days that have a value within
 * the last `windowDays` days (so gaps do not drag the average toward zero).
 * Input must be ascending by date with one value per day (use `dailyWeights`).
 */
export function movingAverage(
  days: readonly { date: DateKey; kg: number }[],
  windowDays = 7,
): MovingAveragePoint[] {
  const out: MovingAveragePoint[] = []
  const ord = days.map((d) => daysBetween('1970-01-01', d.date))
  let start = 0
  let sum = 0
  for (let i = 0; i < days.length; i++) {
    const d = days[i]
    if (!d) continue
    sum += d.kg
    while ((ord[i] ?? 0) - (ord[start] ?? 0) >= windowDays) {
      sum -= days[start]?.kg ?? 0
      start++
    }
    out.push({ date: d.date, kg: d.kg, avg: sum / (i - start + 1) })
  }
  return out
}

export type RangeId = '30d' | '90d' | '1y' | 'all'
export const WEIGHT_RANGES: readonly { id: RangeId; label: string; days: number | null }[] = [
  { id: '30d', label: '30 days', days: 30 },
  { id: '90d', label: '90 days', days: 90 },
  { id: '1y', label: '1 year', days: 365 },
  { id: 'all', label: 'All', days: null },
]

/** Days inside the window ending `today` (inclusive); everything for 'all'. */
export function inRange<T extends { date: DateKey }>(
  days: readonly T[],
  range: RangeId,
  today: DateKey,
): T[] {
  const n = WEIGHT_RANGES.find((r) => r.id === range)?.days
  if (n === null || n === undefined) return [...days]
  const from = addDays(today, -(n - 1))
  return days.filter((d) => d.date >= from && d.date <= today)
}

export interface WeightChange {
  current: DayWeight
  previous: DayWeight
  /** current - previous, in kg. */
  deltaKg: number
}

/**
 * Change versus about a week ago. `current` is the latest day on or before `date`; `previous` is the
 * latest day on or before `date - days`, but no more than `days` earlier than that, so a stale entry
 * is never passed off as "a week ago". Null when either is missing.
 */
export function changeOver(
  daily: readonly DayWeight[],
  date: DateKey,
  days = 7,
): WeightChange | null {
  const upTo = (key: DateKey): DayWeight | undefined => {
    for (let i = daily.length - 1; i >= 0; i--) {
      const d = daily[i]
      if (d && d.date <= key) return d
    }
    return undefined
  }
  const current = upTo(date)
  if (!current) return null
  const target = addDays(date, -days)
  const previous = upTo(target)
  if (!previous || previous.date === current.date) return null
  if (previous.date < addDays(target, -days)) return null
  return { current, previous, deltaKg: current.kg - previous.kg }
}

/** Weigh-ins can be fixed or deleted for today and the two calendar days before it, and no further back. */
export const EDIT_WINDOW_DAYS = 2

/** The one rule for what is editable: `date` is within 2 days before `today` (local keys), and not in the future. */
export function canEditWeight(date: DateKey, today: DateKey): boolean {
  return date <= today && date >= addDays(today, -EDIT_WINDOW_DAYS)
}

/** Most recent logged weight on or before `date` (else the newest overall), in kg; undefined when none. */
export function latestWeightKg(daily: readonly DayWeight[], date: DateKey): number | undefined {
  const onOrBefore = [...daily].reverse().find((d) => d.date <= date)
  return (onOrBefore ?? daily[daily.length - 1])?.kg
}
