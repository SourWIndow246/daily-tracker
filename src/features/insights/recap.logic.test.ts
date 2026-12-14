import { describe, expect, it } from 'vitest'
import type { BaseRow, Budget, Habit, JournalEntry } from '@/core/types'
import type { AffectsData } from './affects.logic'
import {
  buildRecap,
  countWords,
  inRecapWindow,
  isMonthKey,
  longestRun,
  monthBounds,
  monthTitle,
  previousMonth,
  underBudgetAmount,
} from './recap.logic'
import { recapSlides } from './recap.slides'

const base = (): BaseRow => ({
  id: Math.random().toString(36).slice(2),
  userId: null,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  dirty: 0,
})
const empty = (): AffectsData => ({
  habits: [],
  habitLogs: [],
  moodLogs: [],
  sleepLogs: [],
  waterLogs: [],
  workouts: [],
  expenses: [],
  badHabits: [],
  badHabitLogs: [],
  tasks: [],
})
const settings = { waterGoal: 8 }
const habit = (id: string, name: string): Habit => ({
  ...base(),
  id,
  name,
  icon: 'book',
  color: 'teal',
  schedule: { kind: 'daily' },
  archived: false,
  order: 0,
})

describe('month helpers', () => {
  it('validates keys, finds bounds and the previous month across a year end', () => {
    expect(isMonthKey('2026-11')).toBe(true)
    expect(isMonthKey('2026-13')).toBe(false)
    expect(isMonthKey(null)).toBe(false)
    expect(monthBounds('2024-02')).toEqual({ from: '2024-02-01', to: '2024-02-29' })
    expect(previousMonth('2026-01-03')).toBe('2025-12')
    expect(previousMonth('2026-03-31')).toBe('2026-02')
    expect(monthTitle('2026-10')).toBe('October 2026')
  })
  it('opens the Today card only in the first 7 days', () => {
    expect(inRecapWindow(new Date(2026, 10, 1))).toBe(true)
    expect(inRecapWindow(new Date(2026, 10, 7))).toBe(true)
    expect(inRecapWindow(new Date(2026, 10, 8))).toBe(false)
  })
  it('counts words and consecutive runs', () => {
    expect(countWords('  one two\nthree ')).toBe(3)
    expect(countWords('   ')).toBe(0)
    expect(longestRun(['2026-10-03', '2026-10-01', '2026-10-02', '2026-10-05'])).toBe(3)
    expect(longestRun([])).toBe(0)
  })
})

describe('buildRecap', () => {
  it('is empty for a month with nothing', () => {
    const r = buildRecap('2026-10', empty(), [], settings)
    expect(r.daysLogged).toBe(0)
    expect(r.daysInMonth).toBe(31)
    expect(r.mood).toBeNull()
    expect(r.money).toBeNull()
    expect(r.habits).toBeNull()
  })

  it('sums a month and ignores other months and deleted rows', () => {
    const d = empty()
    d.habits.push(habit('h1', 'Read'), habit('h2', 'Stretch'))
    const done = (habitId: string, date: string) => ({ ...base(), habitId, date, done: true })
    d.habitLogs.push(
      done('h1', '2026-10-01'),
      done('h1', '2026-10-02'),
      done('h1', '2026-10-03'),
      done('h2', '2026-10-01'),
      done('h2', '2026-10-05'),
      done('h2', '2026-10-09'),
      done('h2', '2026-10-12'),
      done('h1', '2026-09-30'),
    )
    d.moodLogs.push(
      { ...base(), date: '2026-10-02', mood: 5, energy: 3, tags: [] },
      { ...base(), date: '2026-10-04', mood: 3, energy: 3, tags: [] },
      { ...base(), date: '2026-09-04', mood: 1, energy: 3, tags: [] },
      { ...base(), deletedAt: 1, date: '2026-10-06', mood: 1, energy: 3, tags: [] },
    )
    d.sleepLogs.push(
      { ...base(), date: '2026-10-02', bedTime: '23:00', wakeTime: '07:00', hours: 8, quality: 4 },
      { ...base(), date: '2026-10-03', bedTime: '23:00', wakeTime: '05:00', hours: 6, quality: 2 },
    )
    d.waterLogs.push(
      { ...base(), date: '2026-10-02', glasses: 8 },
      { ...base(), date: '2026-10-03', glasses: 5 },
    )
    d.workouts.push(
      { ...base(), date: '2026-10-02', type: 'Run', minutes: 30, intensity: 2 },
      { ...base(), date: '2026-10-09', type: 'Yoga', minutes: 45, intensity: 1 },
    )
    d.expenses.push(
      { ...base(), date: '2026-10-02', amount: 120000, category: 'Food' },
      { ...base(), date: '2026-10-05', amount: 250000, category: 'Travel' },
      { ...base(), date: '2026-10-06', amount: 15000, category: 'Food' },
      { ...base(), date: '2026-11-01', amount: 999900, category: 'Food' },
    )
    d.badHabitLogs.push(
      { ...base(), badHabitId: 'b', date: '2026-10-02', clean: true },
      { ...base(), badHabitId: 'b2', date: '2026-10-02', clean: true },
      { ...base(), badHabitId: 'b', date: '2026-10-03', clean: false },
    )
    const journal: JournalEntry[] = [
      { ...base(), date: '2026-10-20', body: 'one two three' },
      { ...base(), date: '2026-10-21', body: '   ' },
    ]
    const r = buildRecap('2026-10', d, journal, settings)
    // Oct 1, 2, 3, 4, 5, 6, 9, 12 have logs, plus the journal day on the 20th.
    expect(r.daysLogged).toBe(9)
    expect(r.habits?.bestStreak).toEqual({ name: 'Read', days: 3 })
    expect(r.habits?.mostDone).toEqual({ name: 'Stretch', times: 4 })
    expect(r.mood?.average).toBe(4)
    expect(r.mood?.bestDay).toEqual({ date: '2026-10-02', mood: 5 })
    expect(r.sleep).toEqual({ averageHours: 7, nights: 2 })
    expect(r.water).toEqual({ goalDays: 1, loggedDays: 2, goal: 8 })
    expect(r.workouts).toEqual({ count: 2, minutes: 75 })
    expect(r.money).toEqual({ total: 385000, topCategory: { name: 'Travel', amount: 250000 } })
    expect(r.journal).toEqual({ entries: 1, words: 3 })
    expect(r.clean).toEqual({ days: 1 })
  })
})

describe('underBudgetAmount', () => {
  const budget = (limit: number, deletedAt: number | null = null): Budget => ({
    ...base(),
    category: 'Food',
    monthlyLimit: limit,
    deletedAt,
  })

  it('is the gap between the summed limits and the spend', () => {
    expect(underBudgetAmount([budget(300000), budget(200000)], 385000)).toBe(115000)
  })
  it('is null with no budgets, or only deleted or zero ones', () => {
    expect(underBudgetAmount([], 100)).toBeNull()
    expect(underBudgetAmount([budget(500000, 1), budget(0)], 100)).toBeNull()
  })
  it('is null when spending reaches or passes the limits', () => {
    expect(underBudgetAmount([budget(1000)], 1000)).toBeNull()
    expect(underBudgetAmount([budget(1000)], 1500)).toBeNull()
  })
  it('flows into the recap money block and the money slide', () => {
    const d = empty()
    d.expenses.push({ ...base(), date: '2026-10-02', amount: 120000, category: 'Food' })
    const r = buildRecap('2026-10', d, [], { waterGoal: 8 }, null, [budget(500000)])
    expect(r.money?.underBudget).toBe(380000)
    expect(recapSlides(r).find((s) => s.id === 'money')?.underBudget).toBe(380000)
    const over = buildRecap('2026-10', d, [], { waterGoal: 8 }, null, [budget(100000)])
    expect(over.money).not.toHaveProperty('underBudget')
    expect(recapSlides(over).find((s) => s.id === 'money')?.underBudget).toBeUndefined()
  })

  describe('which budgets and months count', () => {
    const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime()
    const spend = (date: string) => {
      const d = empty()
      d.expenses.push({ ...base(), date, amount: 100000, category: 'Food' })
      return d
    }
    const recap = (month: string, date: string, budgets: Budget[], today: string) =>
      buildRecap(month, spend(date), [], { waterGoal: 8 }, null, budgets, today)

    it('shows no stamp for a month still in progress', () => {
      const r = recap('2026-12', '2026-12-02', [budget(500000)], '2026-12-15')
      expect(r.money?.underBudget).toBeUndefined()
      expect(
        recap('2026-12', '2026-12-02', [budget(500000)], '2027-01-01').money?.underBudget,
      ).toBe(400000)
    })
    it('ignores a budget created after the month ended', () => {
      const late = { ...budget(500000), createdAt: at(2026, 11, 3) }
      const r = recap('2026-10', '2026-10-02', [late], '2026-12-15')
      expect(r.money?.underBudget).toBeUndefined()
    })
    it('ignores a budget deleted before the month began, keeps one deleted during or after', () => {
      const before = { ...budget(500000), deletedAt: at(2026, 9, 20) }
      const after = { ...budget(500000), deletedAt: at(2026, 11, 5) }
      expect(
        recap('2026-10', '2026-10-02', [before], '2026-12-15').money?.underBudget,
      ).toBeUndefined()
      expect(recap('2026-10', '2026-10-02', [after], '2026-12-15').money?.underBudget).toBe(400000)
    })
  })
})
