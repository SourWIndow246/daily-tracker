import { addDays } from '@/core/dates'
import type { DateKey, FlowLevel } from '@/core/types'

/**
 * Pure cycle maths. Everything here is an ESTIMATE from the person's own logs: it is not medical
 * advice and must never be presented as contraception. No clocks and no I/O: callers pass `today`.
 */

export const DEFAULT_CYCLE_LENGTH = 28
export const MIN_CYCLE_LENGTH = 21
export const MAX_CYCLE_LENGTH = 45
export const DEFAULT_PERIOD_LENGTH = 5
/** Only this many of the most recent cycles feed the averages. */
export const CYCLES_USED = 6
/** Days apart (start to start) outside this range are treated as a missed log or noise, not a cycle. */
const PLAUSIBLE_GAP: readonly [number, number] = [15, 90]
/** Two logged days this close (consecutive, or with one empty day between) belong to the same period. */
const MAX_GAP_DAYS = 2
/** After this many days with no new period the cycle day is not shown (the log is out of date). */
export const STALE_AFTER_DAYS = 90
/** Ovulation is estimated this many days before the next period; the fertile window is -5..+1 around it. */
const LUTEAL_DAYS = 14
const FERTILE_BEFORE = 5
const FERTILE_AFTER = 1
/** How many future cycles the calendar projection covers. */
export const PROJECTED_CYCLES = 3

export interface LoggedDay {
  date: DateKey
  flow: FlowLevel
}

export interface Period {
  start: DateKey
  end: DateKey
  /** Days from start to end inclusive (a one-day gap inside the period counts). */
  length: number
  /** Only 'spotting' was logged: not counted as a period. */
  spottingOnly: boolean
}

export interface CycleRow {
  start: DateKey
  /** Days from this start to the next one; null for the cycle still in progress. */
  length: number | null
  periodLength: number
}

export interface NextPeriod {
  /** Best guess for the first day. */
  start: DateKey
  /** Earliest and latest likely first day. */
  from: DateKey
  to: DateKey
  /** Whole days from today to `start` (negative once the guess has passed). */
  daysUntil: number
}

export interface CycleSummary {
  /** Real periods, oldest first. Spotting-only groups are left out. */
  periods: Period[]
  /** Newest first. */
  cycles: CycleRow[]
  avgCycleLength: number
  avgPeriodLength: number
  /** How many finished cycles the average is based on (0 means the default 28 is being used). */
  cyclesUsed: number
  /** Whether the numbers come from the person's own logs (2+ finished cycles) or from defaults. */
  basedOnLogs: boolean
  lastStart: DateKey | null
  /** 1-based day of the current cycle; null when nothing is logged or the log is out of date. */
  cycleDay: number | null
  /** True if the last logged period start is more than STALE_AFTER_DAYS ago. */
  stale: boolean
  /** True while the latest period is probably still going (its last logged day is today or yesterday). */
  inPeriod: boolean
  next: NextPeriod | null
}

/** Whole days from a to b (b - a). DST-proof because both keys go through UTC midnight. */
export function daysBetween(a: DateKey, b: DateKey): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  const ms = Date.UTC(by ?? 0, (bm ?? 1) - 1, bd ?? 1) - Date.UTC(ay ?? 0, (am ?? 1) - 1, ad ?? 1)
  return Math.round(ms / 86_400_000)
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const mean = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0) / xs.length

/**
 * Group logged days into periods: days that are consecutive, or have a single empty day between
 * them, are one period. Duplicate dates are merged. Input order does not matter.
 */
export function groupPeriods(days: readonly LoggedDay[]): Period[] {
  const byDate = new Map<DateKey, FlowLevel>()
  for (const d of days) {
    const seen = byDate.get(d.date)
    // Two rows for one day (a merge leftover): any non-spotting flow wins.
    if (seen === undefined || seen === 'spotting') byDate.set(d.date, d.flow)
  }
  const dates = [...byDate.keys()].sort()
  const groups: DateKey[][] = []
  for (const date of dates) {
    const group = groups[groups.length - 1]
    const prev = group?.[group.length - 1]
    if (group && prev !== undefined && daysBetween(prev, date) <= MAX_GAP_DAYS) group.push(date)
    else groups.push([date])
  }
  return groups.map((g) => {
    const start = g[0] as DateKey
    const end = g[g.length - 1] as DateKey
    return {
      start,
      end,
      length: daysBetween(start, end) + 1,
      spottingOnly: g.every((d) => byDate.get(d) === 'spotting'),
    }
  })
}

/** Finished cycles (start to next start) from periods, oldest first. Implausible gaps are dropped. */
function finishedCycles(periods: readonly Period[]): { start: DateKey; length: number }[] {
  const out: { start: DateKey; length: number }[] = []
  for (let i = 0; i + 1 < periods.length; i++) {
    const a = periods[i]
    const b = periods[i + 1]
    if (!a || !b) continue
    const length = daysBetween(a.start, b.start)
    if (length >= PLAUSIBLE_GAP[0] && length <= PLAUSIBLE_GAP[1])
      out.push({ start: a.start, length })
  }
  return out
}

/** Average cycle length over the last 6 finished cycles, rounded and clamped to 21-45. Default 28. */
export function averageCycleLength(periods: readonly Period[]): number {
  const lengths = finishedCycles(periods)
    .slice(-CYCLES_USED)
    .map((c) => c.length)
  if (lengths.length < 2) return DEFAULT_CYCLE_LENGTH
  return clamp(Math.round(mean(lengths)), MIN_CYCLE_LENGTH, MAX_CYCLE_LENGTH)
}

/**
 * Average period length over the last 6 periods that are finished (the newest one may still be going,
 * so it is skipped when it ended today or yesterday). Rounded; default 5 when none is finished.
 */
export function averagePeriodLength(periods: readonly Period[], today: DateKey): number {
  const done = periods.filter((p) => daysBetween(p.end, today) > 1)
  const lengths = done.slice(-CYCLES_USED).map((p) => p.length)
  if (lengths.length === 0) return DEFAULT_PERIOD_LENGTH
  return clamp(Math.round(mean(lengths)), 1, 10)
}

/** Half-width of the "likely first day" range: how irregular the recent cycles are. */
function spreadDays(periods: readonly Period[]): number {
  const lengths = finishedCycles(periods)
    .slice(-CYCLES_USED)
    .map((c) => c.length)
  if (lengths.length < 2) return 3
  const range = Math.max(...lengths) - Math.min(...lengths)
  return clamp(Math.ceil(range / 2), 1, 5)
}

/** Everything the screens need. Days after `today` are ignored: predictions only use what has happened. */
export function summarize(days: readonly LoggedDay[], today: DateKey): CycleSummary {
  const past = days.filter((d) => d.date <= today)
  const periods = groupPeriods(past).filter((p) => !p.spottingOnly)
  const finished = finishedCycles(periods)
  const cyclesUsed = Math.min(finished.length, CYCLES_USED)
  const avgCycleLength = averageCycleLength(periods)
  const avgPeriodLength = averagePeriodLength(periods, today)

  const rows: CycleRow[] = periods.map((p, i) => {
    const next = periods[i + 1]
    return {
      start: p.start,
      length: next ? daysBetween(p.start, next.start) : null,
      periodLength: p.length,
    }
  })

  const last = periods[periods.length - 1]
  const lastStart = last?.start ?? null
  const sinceStart = lastStart === null ? null : daysBetween(lastStart, today)
  const stale = sinceStart !== null && sinceStart > STALE_AFTER_DAYS
  const cycleDay = sinceStart === null || stale ? null : sinceStart + 1

  let next: NextPeriod | null = null
  if (lastStart !== null && !stale) {
    const start = addDays(lastStart, avgCycleLength)
    const spread = spreadDays(periods)
    next = {
      start,
      from: addDays(start, -spread),
      to: addDays(start, spread),
      daysUntil: daysBetween(today, start),
    }
  }

  return {
    periods,
    cycles: rows.reverse(),
    avgCycleLength,
    avgPeriodLength,
    cyclesUsed,
    basedOnLogs: finished.length >= 2,
    lastStart,
    cycleDay,
    stale,
    inPeriod: last !== undefined && daysBetween(last.end, today) <= 1,
    next,
  }
}

export interface Projection {
  /** Estimated period days (start .. start + average period length - 1), from today onward. */
  periodDays: ReadonlySet<DateKey>
  /** Estimated fertile window days, from today onward. */
  fertileDays: ReadonlySet<DateKey>
  /** Estimated ovulation days (one per projected cycle), from today onward. */
  ovulationDays: ReadonlySet<DateKey>
}

/** Day-by-day estimates for the next few cycles, for the calendar. Empty when there is no basis. */
export function project(summary: CycleSummary, today: DateKey): Projection {
  const periodDays = new Set<DateKey>()
  const fertileDays = new Set<DateKey>()
  const ovulationDays = new Set<DateKey>()
  if (summary.lastStart !== null && !summary.stale) {
    for (let k = 1; k <= PROJECTED_CYCLES; k++) {
      const start = addDays(summary.lastStart, summary.avgCycleLength * k)
      for (let i = 0; i < summary.avgPeriodLength; i++) {
        const d = addDays(start, i)
        if (d >= today) periodDays.add(d)
      }
      const ovulation = addDays(start, -LUTEAL_DAYS)
      if (ovulation >= today) ovulationDays.add(ovulation)
      for (let i = -FERTILE_BEFORE; i <= FERTILE_AFTER; i++) {
        const d = addDays(ovulation, i)
        if (d >= today) fertileDays.add(d)
      }
    }
  }
  return { periodDays, fertileDays, ovulationDays }
}

/** "Next period in ~3 days", "in ~1 day", "expected today", "about 2 days late". */
export function nextPeriodPhrase(next: NextPeriod): string {
  const n = next.daysUntil
  if (n === 0) return 'Next period expected today'
  if (n > 0) return `Next period in ~${n} ${n === 1 ? 'day' : 'days'}`
  const late = -n
  return `Period may be ~${late} ${late === 1 ? 'day' : 'days'} late`
}

/** The short form for a Today card: "next in ~3 days", "due today", "~2 days late". */
export function nextPeriodShort(next: NextPeriod): string {
  const n = next.daysUntil
  if (n === 0) return 'due today'
  if (n > 0) return `next in ~${n} ${n === 1 ? 'day' : 'days'}`
  return `~${-n} ${n === -1 ? 'day' : 'days'} late`
}
