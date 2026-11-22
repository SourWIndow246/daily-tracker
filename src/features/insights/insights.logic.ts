import { addDays, fromKey, monthRange, rangeKeys, toKey, weekRange } from '@/core/dates'
import { formatMoney } from '@/core/settings'
import {
  isPausedOn,
  isRestLog,
  restDaysOf,
  weekdayOf,
  type PauseSpan,
} from '@/features/habits/habits.rest'
import type {
  DateKey,
  Expense,
  Habit,
  HabitLog,
  MoodLog,
  Settings,
  SleepLog,
  WaterLog,
  Workout,
} from '@/core/types'

export interface DateRange {
  from: DateKey
  to: DateKey
}

export interface InsightData {
  habits: Habit[]
  habitLogs: HabitLog[]
  /** Pauses: every day they cover is neutral for all habits. Absent means none. */
  pauses?: PauseSpan[]
  moodLogs: MoodLog[]
  sleepLogs: SleepLog[]
  waterLogs: WaterLog[]
  workouts: Workout[]
  expenses: Expense[]
}

export type InsightSettings = Pick<Settings, 'sleepGoalHours' | 'waterGoal'>

export interface DayParts {
  habits?: number
  mood?: number
  sleep?: number
  water?: number
}

export interface PeriodStats {
  avgMood: number | null
  avgSleep: number | null
  /** 0..1, mean of daily completion over days that have daily habits. */
  habitCompletion: number | null
  workouts: number
  /** Minor units. */
  spend: number
}

export function emptyData(): InsightData {
  return {
    habits: [],
    habitLogs: [],
    moodLogs: [],
    sleepLogs: [],
    waterLogs: [],
    workouts: [],
    expenses: [],
  }
}

const live = <T extends { deletedAt: number | null }>(rows: T[]): T[] =>
  rows.filter((r) => r.deletedAt === null)

const mean = (xs: number[]): number | null =>
  xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n))

// ---- Per-day scoring ----

/** Rows grouped by date once, so scoring a year of days is linear in the data. */
interface DayIndex {
  dailyHabits: { id: string; createdKey: DateKey; restDays: ReadonlySet<number> }[]
  doneByDate: Map<DateKey, Set<string>>
  /** Habits given a one-off rest day, by date. */
  skippedByDate: Map<DateKey, Set<string>>
  pauses: PauseSpan[]
  mood: Map<DateKey, number[]>
  sleep: Map<DateKey, number[]>
  water: Map<DateKey, number>
}

function push<V>(map: Map<DateKey, V[]>, key: DateKey, value: V): void {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

function buildIndex(data: InsightData): DayIndex {
  const doneByDate = new Map<DateKey, Set<string>>()
  const skippedByDate = new Map<DateKey, Set<string>>()
  for (const l of live(data.habitLogs)) {
    const into = l.done ? doneByDate : isRestLog(l) ? skippedByDate : null
    if (!into) continue
    const set = into.get(l.date) ?? new Set<string>()
    set.add(l.habitId)
    into.set(l.date, set)
  }
  const mood = new Map<DateKey, number[]>()
  for (const m of live(data.moodLogs)) push(mood, m.date, m.mood)
  const sleep = new Map<DateKey, number[]>()
  for (const s of live(data.sleepLogs)) push(sleep, s.date, s.hours)
  const water = new Map<DateKey, number>()
  for (const w of live(data.waterLogs)) water.set(w.date, (water.get(w.date) ?? 0) + w.glasses)
  return {
    dailyHabits: live(data.habits)
      .filter((h) => !h.archived && h.schedule.kind === 'daily')
      .map((h) => ({
        id: h.id,
        createdKey: toKey(new Date(h.createdAt)),
        restDays: new Set(restDaysOf(h)),
      })),
    doneByDate,
    skippedByDate,
    pauses: data.pauses ?? [],
    mood,
    sleep,
    water,
  }
}

function partsFromIndex(date: DateKey, ix: DayIndex, s: InsightSettings): DayParts {
  const parts: DayParts = {}
  const done = ix.doneByDate.get(date)
  const skipped = ix.skippedByDate.get(date)
  const paused = isPausedOn(ix.pauses, date)
  const weekday = weekdayOf(date)
  // A neutral day (paused, one-off rest, rest weekday) is not due unless the habit was done anyway.
  const due = ix.dailyHabits.filter(
    (h) =>
      h.createdKey <= date &&
      (done?.has(h.id) === true ||
        !(paused || skipped?.has(h.id) === true || h.restDays.has(weekday))),
  )
  if (due.length > 0) {
    parts.habits = due.filter((h) => done?.has(h.id)).length / due.length
  }
  const mood = mean(ix.mood.get(date) ?? [])
  if (mood !== null) parts.mood = mood / 5
  const sleep = mean(ix.sleep.get(date) ?? [])
  if (sleep !== null && s.sleepGoalHours > 0) parts.sleep = clamp01(sleep / s.sleepGoalHours)
  const water = ix.water.get(date)
  if (water !== undefined && s.waterGoal > 0) parts.water = clamp01(water / s.waterGoal)
  return parts
}

function scoreOf(parts: DayParts): number | null {
  return mean(Object.values(parts))
}

export function dailyParts(date: DateKey, data: InsightData, settings: InsightSettings): DayParts {
  return partsFromIndex(date, buildIndex(data), settings)
}

/** 0..1 mean of the parts that exist for the day, or null when nothing was logged. */
export function dailyScore(
  date: DateKey,
  data: InsightData,
  settings: InsightSettings,
): number | null {
  return scoreOf(dailyParts(date, data, settings))
}

/** Parts for every day in the range that has any data. */
export function partsMap(
  range: DateRange,
  data: InsightData,
  settings: InsightSettings,
): Record<DateKey, DayParts> {
  const ix = buildIndex(data)
  const out: Record<DateKey, DayParts> = {}
  for (const d of rangeKeys(range.from, range.to)) {
    const parts = partsFromIndex(d, ix, settings)
    if (scoreOf(parts) !== null) out[d] = parts
  }
  return out
}

/** Scores for every day in the range that has data. */
export function scoreMap(
  range: DateRange,
  data: InsightData,
  settings: InsightSettings,
): Record<DateKey, number> {
  const out: Record<DateKey, number> = {}
  for (const [d, parts] of Object.entries(partsMap(range, data, settings))) {
    const score = scoreOf(parts)
    if (score !== null) out[d] = score
  }
  return out
}

// ---- Period stats ----

export function periodStats(
  range: DateRange,
  data: InsightData,
  settings: InsightSettings,
): PeriodStats {
  const inRange = <T extends { date: DateKey; deletedAt: number | null }>(rows: T[]): T[] =>
    live(rows).filter((r) => r.date >= range.from && r.date <= range.to)
  const ix = buildIndex(data)
  const habitDays = rangeKeys(range.from, range.to).flatMap((d) => {
    const h = partsFromIndex(d, ix, settings).habits
    return h === undefined ? [] : [h]
  })
  return {
    avgMood: mean(inRange(data.moodLogs).map((m) => m.mood)),
    avgSleep: mean(inRange(data.sleepLogs).map((s) => s.hours)),
    habitCompletion: mean(habitDays),
    workouts: inRange(data.workouts).length,
    spend: inRange(data.expenses).reduce((sum, e) => sum + e.amount, 0),
  }
}

// ---- Ranges ----

export type RangePreset = 'thisWeek' | 'lastWeek' | 'thisMonth' | 'last3Months' | 'thisYear'

export const RANGE_PRESETS: { id: RangePreset; label: string }[] = [
  { id: 'thisWeek', label: 'This week' },
  { id: 'lastWeek', label: 'Last week' },
  { id: 'thisMonth', label: 'This month' },
  { id: 'last3Months', label: 'Last 3 months' },
  { id: 'thisYear', label: 'This year' },
]

export function rangeFor(preset: RangePreset, today: DateKey, weekStartsOn: 0 | 1): DateRange {
  switch (preset) {
    case 'thisWeek':
      return weekRange(today, weekStartsOn)
    case 'lastWeek':
      return weekRange(addDays(today, -7), weekStartsOn)
    case 'thisMonth':
      return monthRange(today)
    case 'last3Months': {
      const d = fromKey(today)
      return { from: toKey(new Date(d.getFullYear(), d.getMonth() - 2, 1)), to: today }
    }
    case 'thisYear':
      return { from: `${fromKey(today).getFullYear()}-01-01`, to: today }
  }
}

/** Drops days after `today`, so partial periods compare like with like. */
export function clampRange(range: DateRange, today: DateKey): DateRange {
  return { from: range.from, to: range.to > today ? today : range.to }
}

/** The equal-length range that ends the day before `range` starts. */
export function previousRange(range: DateRange): DateRange {
  const days = rangeKeys(range.from, range.to).length
  return { from: addDays(range.from, -days), to: addDays(range.from, -1) }
}

// ---- Best weekday ----

export interface BestWeekday {
  /** 0 = Sunday, as Date#getDay. */
  weekday: number
  average: number
  /** Average score per weekday index; null when that weekday has no scored days. */
  averages: (number | null)[]
}

export function bestWeekday(scores: Record<DateKey, number>): BestWeekday | null {
  const buckets: number[][] = [[], [], [], [], [], [], []]
  for (const [date, score] of Object.entries(scores)) buckets[fromKey(date).getDay()]?.push(score)
  const averages = buckets.map(mean)
  let bestDay = -1
  for (let i = 0; i < averages.length; i++) {
    const avg = averages[i]
    if (avg === null || avg === undefined) continue
    const current = averages[bestDay]
    if (current === null || current === undefined || avg > current) bestDay = i
  }
  const average = averages[bestDay]
  return average === null || average === undefined ? null : { weekday: bestDay, average, averages }
}

// ---- Plain-language review ----

const oneDecimal = (n: number): string => (Math.round(n * 10) / 10).toFixed(1)

export function weeklyReview(stats: PeriodStats, settings: InsightSettings): string[] {
  const lines: string[] = []
  if (stats.avgSleep !== null) {
    const diff = Math.round((stats.avgSleep - settings.sleepGoalHours) * 10) / 10
    const base = `You slept ${oneDecimal(stats.avgSleep)} h on average`
    if (diff === 0) lines.push(`${base}, right on your goal.`)
    else
      lines.push(
        `${base}, ${oneDecimal(Math.abs(diff))} h ${diff < 0 ? 'under' : 'over'} your goal.`,
      )
  }
  if (stats.avgMood !== null) {
    lines.push(`Your mood averaged ${oneDecimal(stats.avgMood)} out of 5.`)
  }
  if (stats.habitCompletion !== null) {
    lines.push(`You completed ${Math.round(stats.habitCompletion * 100)}% of your daily habits.`)
  }
  if (stats.workouts > 0) {
    lines.push(`You logged ${stats.workouts} ${stats.workouts === 1 ? 'workout' : 'workouts'}.`)
  }
  if (stats.spend > 0) lines.push(`You spent ${formatMoney(stats.spend)}.`)
  if (lines.length === 0) {
    return ['Nothing logged in this period yet. Log your day and your review will appear here.']
  }
  return lines.slice(0, 5)
}
