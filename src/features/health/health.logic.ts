import { addDays, todayKey, weekRange } from '@/core/dates'
import type { DateKey, MoodLog, SleepLog, WaterLog, Workout } from '@/core/types'

const mean = (xs: number[]): number | null =>
  xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length

export function averageMood(logs: readonly MoodLog[]): number | null {
  return mean(logs.map((l) => l.mood))
}

export function avgSleep(logs: readonly SleepLog[]): number | null {
  return mean(logs.map((l) => l.hours))
}

/** Total hours short of the goal; nights above the goal do not pay debt back. */
export function sleepDebt(logs: readonly SleepLog[], goalHours: number): number {
  return logs.reduce((sum, l) => sum + Math.max(0, goalHours - l.hours), 0)
}

/**
 * Consecutive days meeting the goal, ending at `end` (default today). A day still in
 * progress does not break the streak: if `end` is short of the goal we count from the day before.
 */
export function waterStreak(
  logs: readonly WaterLog[],
  goal: number,
  end: DateKey = todayKey(),
): number {
  if (goal <= 0) return 0
  const met = new Set(logs.filter((l) => l.glasses >= goal).map((l) => l.date))
  let day = met.has(end) ? end : addDays(end, -1)
  let count = 0
  while (met.has(day)) {
    count++
    day = addDays(day, -1)
  }
  return count
}

export function workoutMinutesByWeek(
  logs: readonly Workout[],
  weekStartsOn: 0 | 1,
): { weekStart: DateKey; minutes: number }[] {
  const totals = new Map<DateKey, number>()
  for (const w of logs) {
    const start = weekRange(w.date, weekStartsOn).from
    totals.set(start, (totals.get(start) ?? 0) + w.minutes)
  }
  return [...totals]
    .map(([weekStart, minutes]) => ({ weekStart, minutes }))
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
}

export interface TagImpact {
  tag: string
  count: number
  withAvg: number
  withoutAvg: number
  diff: number
}

const MIN_TAG_COUNT = 3

/** Mean mood on days with vs without each tag (tags used >= 3 times and absent on some day). */
export function tagMoodImpact(logs: readonly MoodLog[]): TagImpact[] {
  const tags = new Set(logs.flatMap((l) => l.tags))
  const out: TagImpact[] = []
  for (const tag of tags) {
    const withTag = logs.filter((l) => l.tags.includes(tag)).map((l) => l.mood)
    const without = logs.filter((l) => !l.tags.includes(tag)).map((l) => l.mood)
    const withAvg = mean(withTag)
    const withoutAvg = mean(without)
    if (withTag.length < MIN_TAG_COUNT || withAvg === null || withoutAvg === null) continue
    out.push({ tag, count: withTag.length, withAvg, withoutAvg, diff: withAvg - withoutAvg })
  }
  return out.sort((a, b) => b.diff - a.diff)
}

const fmtHours = (h: number) => `${Number(h.toFixed(2))} h`

/** Plain-language comparison with the goal, e.g. "0.5 h under your 8 h goal". */
export function goalSummary(hours: number, goal: number): string {
  const diff = Number((hours - goal).toFixed(2))
  if (diff === 0) return `Right on your ${fmtHours(goal)} goal`
  return `${fmtHours(Math.abs(diff))} ${diff < 0 ? 'under' : 'over'} your ${fmtHours(goal)} goal`
}

export function describeImpact(r: TagImpact): string {
  const d = Number(Math.abs(r.diff).toFixed(1))
  if (d === 0) return `Your mood looks the same on days tagged ${r.tag}.`
  return `You feel about ${d} ${r.diff > 0 ? 'better' : 'lower'} on days tagged ${r.tag}.`
}
