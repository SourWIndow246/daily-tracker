import { addDays, fromKey, monthRange, rangeKeys, todayKey } from '@/core/dates'
import type { Budget, DateKey, JournalEntry } from '@/core/types'
import { buildDays, type AffectsData, type AffectsSettings, type Finding } from './affects.logic'

/** 'YYYY-MM'. */
export type MonthKey = string

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/
export const isMonthKey = (s: string | null | undefined): s is MonthKey =>
  typeof s === 'string' && MONTH_RE.test(s)

export const monthOf = (date: DateKey): MonthKey => date.slice(0, 7)

export function monthBounds(m: MonthKey): { from: DateKey; to: DateKey } {
  return monthRange(`${m}-01`)
}

/** The month before `date`'s month. */
export function previousMonth(date: DateKey): MonthKey {
  return monthOf(addDays(`${monthOf(date)}-01`, -1))
}

const nameFmt = new Intl.DateTimeFormat('en-IN', { month: 'long' })
export const monthName = (m: MonthKey): string => nameFmt.format(fromKey(`${m}-01`))
export const monthTitle = (m: MonthKey): string => `${monthName(m)} ${m.slice(0, 4)}`

/** Today's quiet recap card shows for the first 7 days of a month. */
export const inRecapWindow = (d: Date): boolean => d.getDate() <= 7

export interface Recap {
  month: MonthKey
  name: string
  daysInMonth: number
  /** Days with any log (including a journal entry). */
  daysLogged: number
  habits: {
    bestStreak: { name: string; days: number }
    mostDone: { name: string; times: number }
  } | null
  mood: { average: number; days: number; bestDay: { date: DateKey; mood: number } } | null
  sleep: { averageHours: number; nights: number } | null
  water: { goalDays: number; loggedDays: number; goal: number } | null
  workouts: { count: number; minutes: number } | null
  /** Minor units. */
  money: {
    total: number
    topCategory: { name: string; amount: number }
    /** Minor units left under the sum of monthly budget limits. Absent when no budgets or not under. */
    underBudget?: number
  } | null
  journal: { entries: number; words: number } | null
  clean: { days: number } | null
  finding: Finding | null
}

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length
const live = <T extends { deletedAt: number | null }>(rows: T[]): T[] =>
  rows.filter((r) => r.deletedAt === null)

/**
 * How far total spending stayed under the sum of the monthly budget limits, in minor units.
 * `null` when there are no budgets, or spending reached or passed the limits. With `month`, only
 * budgets that existed during it count (created by its last day, not deleted before its first);
 * without, only the live ones.
 */
export function underBudgetAmount(
  budgets: readonly Budget[],
  total: number,
  month?: MonthKey,
): number | null {
  let existed = (b: Budget) => b.deletedAt === null
  if (month !== undefined) {
    const { from, to } = monthBounds(month)
    const start = fromKey(from).getTime()
    const end = fromKey(addDays(to, 1)).getTime() - 1
    existed = (b) => b.createdAt <= end && (b.deletedAt === null || b.deletedAt >= start)
  }
  const limits = budgets
    .filter((b) => existed(b) && b.monthlyLimit > 0)
    .reduce((a, b) => a + b.monthlyLimit, 0)
  return limits > 0 && total < limits ? limits - total : null
}

export function countWords(text: string): number {
  const t = text.trim()
  return t === '' ? 0 : t.split(/\s+/).length
}

/** Longest run of consecutive dates in a list (any order, duplicates ignored). */
export function longestRun(dates: readonly DateKey[]): number {
  const sorted = [...new Set(dates)].sort()
  let best = 0
  let run = 0
  let prev: DateKey | null = null
  for (const d of sorted) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

/**
 * Totals and highlights for one calendar month. `data` may cover more than the month (the
 * "what affects what" finding needs earlier days); everything here filters to the month.
 */
export function buildRecap(
  month: MonthKey,
  data: AffectsData,
  journal: JournalEntry[],
  settings: AffectsSettings,
  finding: Finding | null = null,
  budgets: readonly Budget[] = [],
  today: DateKey = todayKey(),
): Recap {
  const { from, to } = monthBounds(month)
  const inMonth = (d: DateKey) => d >= from && d <= to
  const days = buildDays(from, to, data, settings)
  const entries = live(journal).filter((j) => inMonth(j.date) && j.body.trim() !== '')
  const logged = new Set<DateKey>([...days.map((d) => d.date), ...entries.map((j) => j.date)])

  const doneByHabit = new Map<string, DateKey[]>()
  for (const l of live(data.habitLogs)) {
    if (!l.done || !inMonth(l.date)) continue
    const list = doneByHabit.get(l.habitId) ?? []
    list.push(l.date)
    doneByHabit.set(l.habitId, list)
  }
  let habits: Recap['habits'] = null
  for (const h of live(data.habits)) {
    const dates = doneByHabit.get(h.id)
    if (!dates || dates.length === 0) continue
    const streak = longestRun(dates)
    const count = new Set(dates).size
    if (!habits) {
      habits = {
        bestStreak: { name: h.name, days: streak },
        mostDone: { name: h.name, times: count },
      }
      continue
    }
    if (streak > habits.bestStreak.days) habits.bestStreak = { name: h.name, days: streak }
    if (count > habits.mostDone.times) habits.mostDone = { name: h.name, times: count }
  }

  const moods = days.filter((d) => d.mood !== undefined)
  let best: { date: DateKey; mood: number } | null = null
  for (const d of moods) {
    if (d.mood !== undefined && (!best || d.mood > best.mood)) best = { date: d.date, mood: d.mood }
  }
  const sleeps = days.filter((d) => d.sleepHours !== undefined)
  const waters = days.filter((d) => d.waterGlasses !== undefined)
  const goalDays = waters.filter((d) => (d.waterGlasses ?? 0) >= settings.waterGoal).length
  const workouts = live(data.workouts).filter((w) => inMonth(w.date))
  const expenses = live(data.expenses).filter((e) => inMonth(e.date))
  const byCat = new Map<string, number>()
  for (const e of expenses) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount)
  let top: { name: string; amount: number } | null = null
  for (const [name, amount] of byCat) {
    if (!top || amount > top.amount) top = { name, amount }
  }
  const cleanDays = new Set(
    live(data.badHabitLogs)
      .filter((l) => l.clean && inMonth(l.date))
      .map((l) => l.date),
  )

  const spent = expenses.reduce((a, e) => a + e.amount, 0)
  // The stamp is a verdict on a finished month; a month still in progress has none yet.
  const under = to < today ? underBudgetAmount(budgets, spent, month) : null
  return {
    month,
    name: monthName(month),
    daysInMonth: rangeKeys(from, to).length,
    daysLogged: logged.size,
    habits,
    mood:
      moods.length > 0 && best
        ? { average: mean(moods.map((d) => d.mood ?? 0)), days: moods.length, bestDay: best }
        : null,
    sleep:
      sleeps.length > 0
        ? { averageHours: mean(sleeps.map((d) => d.sleepHours ?? 0)), nights: sleeps.length }
        : null,
    water:
      waters.length > 0 ? { goalDays, loggedDays: waters.length, goal: settings.waterGoal } : null,
    workouts:
      workouts.length > 0
        ? { count: workouts.length, minutes: workouts.reduce((a, w) => a + w.minutes, 0) }
        : null,
    money:
      top && expenses.length > 0
        ? { total: spent, topCategory: top, ...(under !== null ? { underBudget: under } : {}) }
        : null,
    journal:
      entries.length > 0
        ? { entries: entries.length, words: entries.reduce((a, j) => a + countWords(j.body), 0) }
        : null,
    clean: cleanDays.size > 0 ? { days: cleanDays.size } : null,
    finding,
  }
}
