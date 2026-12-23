import { describe, expect, it } from 'vitest'
import { addDays } from '@/core/dates'
import type { Budget, Expense, Income, RecurringExpense } from '@/core/types'
import { lastDays } from '@/features/health/range'
import {
  budgetMonth,
  categoryBreakdown,
  compareTotals,
  dailySpend,
  spendSentence,
  type Change,
  incomeVsSpending,
  recurringSplit,
  summarizeSpending,
  topExpenses,
  weekdayPattern,
} from './money.logic'

let n = 0
const row = () => ({
  id: `r${++n}`,
  userId: null,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  dirty: 0 as const,
})
const exp = (
  date: string,
  amount: number,
  category = 'Food',
  over: Partial<Expense> = {},
): Expense => ({
  ...row(),
  date,
  amount,
  category,
  ...over,
})
const inc = (date: string, amount: number, over: Partial<Income> = {}): Income => ({
  ...row(),
  date,
  amount,
  source: 'Salary',
  ...over,
})
const budget = (category: string, monthlyLimit: number, over: Partial<Budget> = {}): Budget => ({
  ...row(),
  category,
  monthlyLimit,
  ...over,
})
const rec = (amount: number, over: Partial<RecurringExpense> = {}): RecurringExpense => ({
  ...row(),
  amount,
  category: 'Bills',
  dayOfMonth: 1,
  startMonth: '2026-01',
  active: true,
  ...over,
})

// 2026-03-01 is a Sunday. The 10 days 2026-03-01..2026-03-10 end on a Tuesday.
const range = { from: '2026-03-01', to: '2026-03-10' }
// previous period: 2026-02-19..2026-02-28

describe('compareTotals', () => {
  it('reports up and down as whole percents', () => {
    expect(compareTotals(118, 100)).toEqual({ direction: 'up', percent: 18, delta: 18 })
    expect(compareTotals(50, 100)).toEqual({ direction: 'down', percent: 50, delta: -50 })
  })
  it('says new, never infinity, when there was nothing before', () => {
    expect(compareTotals(500, 0)).toEqual({ direction: 'new', percent: 0, delta: 500 })
  })
  it('says none when both periods are empty', () => {
    expect(compareTotals(0, 0).direction).toBe('none')
  })
  it('says same when equal or when the change rounds to nothing', () => {
    expect(compareTotals(100, 100).direction).toBe('same')
    expect(compareTotals(100_001, 100_000).direction).toBe('same')
  })
  it('shows a full drop to zero as down 100%', () => {
    expect(compareTotals(0, 400)).toEqual({ direction: 'down', percent: 100, delta: -400 })
  })
})

describe('summarizeSpending', () => {
  it('handles an empty range', () => {
    const s = summarizeSpending([], range)
    expect(s).toMatchObject({
      total: 0,
      days: 10,
      daysWithSpending: 0,
      averagePerDay: 0,
      biggestDay: null,
      previousTotal: 0,
    })
    expect(s.change.direction).toBe('none')
  })
  it('averages over the whole range, not only days with spending', () => {
    const s = summarizeSpending([exp('2026-03-02', 1000), exp('2026-03-05', 500)], range)
    expect(s.total).toBe(1500)
    expect(s.daysWithSpending).toBe(2)
    expect(s.averagePerDay).toBe(150)
  })
  it('finds the biggest day by summing the day, newest wins a tie', () => {
    const s = summarizeSpending(
      [exp('2026-03-02', 400), exp('2026-03-02', 700), exp('2026-03-04', 1100)],
      range,
    )
    expect(s.biggestDay).toEqual({ date: '2026-03-04', amount: 1100 })
  })
  it('ignores deleted rows and rows outside both periods', () => {
    const s = summarizeSpending(
      [
        exp('2026-03-02', 1000, 'Food', { deletedAt: 5 }),
        exp('2026-03-03', 200),
        exp('2026-01-01', 9999),
        exp('2026-03-11', 9999),
      ],
      range,
    )
    expect(s.total).toBe(200)
    expect(s.previousTotal).toBe(0)
  })
  it('compares with the previous period of equal length', () => {
    const s = summarizeSpending(
      [exp('2026-02-19', 1000), exp('2026-02-28', 1000), exp('2026-03-01', 2360)],
      range,
    )
    expect(s.previousTotal).toBe(2000)
    expect(s.change).toEqual({ direction: 'up', percent: 18, delta: 360 })
  })
  it('does not count a row from the day before the previous period', () => {
    const s = summarizeSpending([exp('2026-02-18', 5000), exp('2026-03-01', 100)], range)
    expect(s.previousTotal).toBe(0)
    expect(s.change.direction).toBe('new')
  })
  it('works for the Year range with leap-safe 365 day windows', () => {
    const year = lastDays(365, '2026-12-14')
    const s = summarizeSpending(
      [
        exp('2026-12-14', 36500),
        exp(addDays(year.from, -1), 18250),
        exp(addDays(year.from, -365), 1),
      ],
      year,
    )
    expect(s.days).toBe(365)
    expect(s.total).toBe(36500)
    expect(s.averagePerDay).toBe(100)
    expect(s.previousTotal).toBe(18251)
    expect(s.change.direction).toBe('up')
  })
})

describe('incomeVsSpending', () => {
  it('nets income against spending and gives a savings rate', () => {
    const r = incomeVsSpending([inc('2026-03-01', 10000)], [exp('2026-03-02', 7500)], range)
    expect(r).toEqual({ income: 10000, spent: 7500, net: 2500, savingsRate: 25 })
  })
  it('goes negative when overspent', () => {
    const r = incomeVsSpending([inc('2026-03-01', 1000)], [exp('2026-03-02', 1500)], range)
    expect(r.net).toBe(-500)
    expect(r.savingsRate).toBe(-50)
  })
  it('has no savings rate without income', () => {
    const r = incomeVsSpending([], [exp('2026-03-02', 1500)], range)
    expect(r).toEqual({ income: 0, spent: 1500, net: -1500, savingsRate: null })
  })
  it('ignores deleted and out-of-range income', () => {
    const r = incomeVsSpending(
      [inc('2026-03-01', 500, { deletedAt: 1 }), inc('2026-02-01', 500)],
      [],
      range,
    )
    expect(r.income).toBe(0)
    expect(r.savingsRate).toBeNull()
  })
})

describe('categoryBreakdown', () => {
  it('returns nothing for an empty range', () => {
    expect(categoryBreakdown([], range)).toEqual({
      rows: [],
      biggestRiser: null,
      biggestFaller: null,
    })
  })
  it('gives totals, shares and the change per category, biggest first', () => {
    const b = categoryBreakdown(
      [
        exp('2026-03-02', 3000, 'Food'),
        exp('2026-03-03', 1000, 'Fun'),
        exp('2026-02-20', 1000, 'Food'),
        exp('2026-02-21', 2000, 'Fun'),
      ],
      range,
    )
    expect(b.rows.map((r) => [r.category, r.total, r.share])).toEqual([
      ['Food', 3000, 75],
      ['Fun', 1000, 25],
    ])
    expect(b.rows[0]?.change).toEqual({ direction: 'up', percent: 200, delta: 2000 })
    expect(b.biggestRiser?.category).toBe('Food')
    expect(b.biggestFaller?.category).toBe('Fun')
  })
  it('marks a category with no earlier spending as new', () => {
    const b = categoryBreakdown([exp('2026-03-02', 800, 'Health')], range)
    expect(b.rows[0]?.change.direction).toBe('new')
    expect(b.biggestRiser?.category).toBe('Health')
    expect(b.biggestFaller).toBeNull()
  })
  it('keeps a category that dropped to zero so the faller is visible', () => {
    const b = categoryBreakdown(
      [exp('2026-03-02', 100, 'Food'), exp('2026-02-20', 900, 'Travel')],
      range,
    )
    const travel = b.rows.find((r) => r.category === 'Travel')
    expect(travel).toMatchObject({ total: 0, share: 0, previousTotal: 900 })
    expect(b.biggestFaller?.category).toBe('Travel')
  })
  it('does not name a riser or faller whose change rounds to 0%', () => {
    const b = categoryBreakdown(
      [exp('2026-03-02', 997, 'Food'), exp('2026-02-20', 1000, 'Food')],
      range,
    )
    expect(b.rows[0]?.change.direction).toBe('same')
    expect(b.biggestFaller).toBeNull()
  })
  it('breaks ties alphabetically and skips deleted rows', () => {
    const b = categoryBreakdown(
      [
        exp('2026-03-02', 500, 'Zoo'),
        exp('2026-03-02', 500, 'Art'),
        exp('2026-03-02', 9000, 'Ghost', { deletedAt: 1 }),
      ],
      range,
    )
    expect(b.rows.map((r) => r.category)).toEqual(['Art', 'Zoo'])
    expect(b.biggestRiser?.category).toBe('Art')
  })
})

describe('budgetMonth', () => {
  const today = '2026-03-10'
  it('is empty when there are no budgets', () => {
    expect(budgetMonth([], [exp('2026-03-02', 100)], today).rows).toEqual([])
  })
  it('counts only this month up to today, and skips deleted rows and budgets', () => {
    const m = budgetMonth(
      [budget('Food', 10000), budget('Fun', 5000, { deletedAt: 1 })],
      [
        exp('2026-03-02', 2000, 'Food'),
        exp('2026-02-28', 9000, 'Food'),
        exp('2026-03-05', 7000, 'Food', { deletedAt: 1 }),
        exp('2026-03-20', 7000, 'Food'),
      ],
      today,
    )
    expect(m.rows).toHaveLength(1)
    expect(m.rows[0]).toMatchObject({ category: 'Food', spent: 2000, status: 'ok' })
    expect(m).toMatchObject({ dayOfMonth: 10, daysInMonth: 31 })
  })
  it('projects the month end from the daily pace', () => {
    const m = budgetMonth([budget('Food', 5000)], [exp('2026-03-04', 1000, 'Food')], today)
    // 1000 over 10 days = 100 a day, 31 days
    expect(m.rows[0]?.projected).toBe(3100)
    expect(m.rows[0]?.projectedOver).toBe(false)
  })
  it('counts recurring payments once instead of extending them to month end', () => {
    const m = budgetMonth(
      [budget('Home', 25000)],
      [exp('2026-03-01', 20000, 'Home', { recurringId: 'rent' }), exp('2026-03-05', 100, 'Home')],
      today,
    )
    // Rent stays 20000; only the 100 of everyday spending is paced: 100 / 10 * 31 = 310.
    expect(m.rows[0]?.projected).toBe(20310)
    expect(m.rows[0]?.projectedOver).toBe(false)
  })
  it('adds repeating payments still to come this month', () => {
    const rent = {
      ...row(),
      amount: 10000,
      category: 'Home',
      dayOfMonth: 25,
      startMonth: '2026-03',
      active: true,
    }
    const spent = [exp('2026-03-02', 1000, 'Home')]
    const at = (r: typeof rent) =>
      budgetMonth([budget('Home', 12000)], spent, today, [r]).rows[0]?.projected
    expect(at(rent)).toBe(13100)
    expect(at({ ...rent, active: false })).toBe(3100)
    expect(at({ ...rent, dayOfMonth: 5 })).toBe(3100)
    expect(at({ ...rent, category: 'Food' })).toBe(3100)
  })
  it('does not turn one big payment into a daily pace', () => {
    const m = budgetMonth([budget('Home', 20000)], [exp('2026-03-02', 18000, 'Home')], '2026-03-03')
    expect(m.rows[0]?.projected).toBe(18000)
  })
  it('flags near, over, and a projected overrun', () => {
    const m = budgetMonth(
      [budget('Food', 1000), budget('Fun', 1000), budget('Bills', 10000)],
      [
        exp('2026-03-02', 850, 'Food'),
        exp('2026-03-02', 1200, 'Fun'),
        exp('2026-03-02', 4000, 'Bills'),
      ],
      today,
    )
    const by = Object.fromEntries(m.rows.map((r) => [r.category, r]))
    expect(by.Food?.status).toBe('near')
    expect(by.Fun?.status).toBe('over')
    expect(by.Bills?.status).toBe('ok')
    expect(by.Bills?.projectedOver).toBe(true)
    expect(m.rows[0]?.category).toBe('Fun')
  })
  it('does not project in the first days of the month', () => {
    const m = budgetMonth([budget('Food', 1000)], [exp('2026-03-02', 900, 'Food')], '2026-03-02')
    expect(m.rows[0]?.projected).toBeNull()
    expect(m.rows[0]?.projectedOver).toBe(false)
  })
  it('uses the real length of February', () => {
    const m = budgetMonth([budget('Food', 100000)], [exp('2026-02-14', 1400, 'Food')], '2026-02-14')
    expect(m.daysInMonth).toBe(28)
    expect(m.rows[0]?.projected).toBe(2800)
  })
})

describe('recurringSplit', () => {
  it('splits recurring postings from one-off spending', () => {
    const s = recurringSplit(
      [exp('2026-03-01', 3000, 'Bills', { recurringId: 'a' }), exp('2026-03-02', 1000, 'Food')],
      [rec(3000, { id: 'a', note: 'Rent' })],
      range,
    )
    expect(s).toMatchObject({ recurring: 3000, oneOff: 1000, recurringShare: 75 })
    expect(s.items).toEqual([{ id: 'a', category: 'Bills', label: 'Rent', monthly: 3000 }])
    expect(s.monthlyTotal).toBe(3000)
  })
  it('handles an empty range with no share', () => {
    const s = recurringSplit([], [], range)
    expect(s).toMatchObject({
      recurring: 0,
      oneOff: 0,
      recurringShare: 0,
      items: [],
      monthlyTotal: 0,
    })
  })
  it('lists only active, live recurring items, biggest first, falling back to the category', () => {
    const s = recurringSplit(
      [],
      [
        rec(500, { id: 'a', note: '  ', category: 'Bills' }),
        rec(900, { id: 'b', note: 'Gym', category: 'Health' }),
        rec(700, { id: 'c', active: false }),
        rec(800, { id: 'd', deletedAt: 3 }),
      ],
      range,
    )
    expect(s.items.map((i) => [i.label, i.monthly])).toEqual([
      ['Gym', 900],
      ['Bills', 500],
    ])
    expect(s.monthlyTotal).toBe(1400)
  })
  it('still counts postings from a recurring item that was since deleted, but not deleted postings', () => {
    const s = recurringSplit(
      [
        exp('2026-03-01', 400, 'Bills', { recurringId: 'gone' }),
        exp('2026-03-02', 999, 'Bills', { recurringId: 'gone', deletedAt: 1 }),
      ],
      [],
      range,
    )
    expect(s.recurring).toBe(400)
    expect(s.recurringShare).toBe(100)
  })
})

describe('weekdayPattern', () => {
  it('is empty with no spending', () => {
    const p = weekdayPattern([], range)
    expect(p.top).toBeNull()
    expect(p.days).toHaveLength(7)
  })
  it('orders the week from Monday by default and from Sunday on request', () => {
    expect(weekdayPattern([], range).days.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0])
    expect(weekdayPattern([], range, 0).days.map((d) => d.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6])
  })
  it('averages per occurrence so an extra weekday in the range does not win', () => {
    // 2026-03-01 Sunday .. 03-10 Tuesday: Sun, Mon, Tue occur twice, the rest once.
    const p = weekdayPattern(
      [
        exp('2026-03-01', 1000), // Sunday
        exp('2026-03-08', 1000), // Sunday: 2000 over 2 = 1000
        exp('2026-03-06', 1500), // Friday: 1500 over 1
      ],
      range,
    )
    const sun = p.days.find((d) => d.weekday === 0)
    expect(sun).toMatchObject({ total: 2000, occurrences: 2, average: 1000 })
    expect(p.top?.weekday).toBe(5)
  })
  it('ignores deleted and out-of-range rows', () => {
    const p = weekdayPattern(
      [exp('2026-03-02', 100, 'Food', { deletedAt: 1 }), exp('2026-02-01', 100)],
      range,
    )
    expect(p.top).toBeNull()
  })
})

describe('topExpenses', () => {
  it('returns the three biggest, largest first', () => {
    const t = topExpenses(
      [
        exp('2026-03-01', 100),
        exp('2026-03-02', 900),
        exp('2026-03-03', 500),
        exp('2026-03-04', 700),
        exp('2026-03-05', 9999, 'Food', { deletedAt: 1 }),
        exp('2026-02-05', 9999),
      ],
      range,
    )
    expect(t.map((e) => e.amount)).toEqual([900, 700, 500])
  })
  it('returns fewer than three when there is less, and none when empty', () => {
    expect(topExpenses([exp('2026-03-01', 100)], range)).toHaveLength(1)
    expect(topExpenses([], range)).toEqual([])
  })
  it('puts the newer expense first on equal amounts', () => {
    const t = topExpenses([exp('2026-03-01', 500), exp('2026-03-04', 500)], range)
    expect(t.map((e) => e.date)).toEqual(['2026-03-04', '2026-03-01'])
  })
})

describe('dailySpend', () => {
  it('sums per day, skips deleted and out-of-range rows, oldest first', () => {
    expect(
      dailySpend(
        [
          exp('2026-03-05', 100),
          exp('2026-03-02', 500),
          exp('2026-03-02', 250),
          exp('2026-03-03', 100, 'Food', { deletedAt: 1 }),
          exp('2026-02-01', 900),
        ],
        range,
      ),
    ).toEqual([
      { date: '2026-03-02', value: 750 },
      { date: '2026-03-05', value: 100 },
    ])
  })
})

describe('spendSentence', () => {
  const money = (m: number) => `R${m / 100}`
  const s = (total: number, change: Change, days = 30) =>
    spendSentence({ total, change, days }, money)
  it('says more, less, same, new and none in plain words', () => {
    expect(s(368200, compareTotals(118, 100))).toBe(
      'You spent R3682, 18% more than the 30 days before.',
    )
    expect(s(100, compareTotals(50, 100))).toBe('You spent R1, 50% less than the 30 days before.')
    expect(s(100, compareTotals(100, 100))).toBe(
      'You spent R1, about the same as the 30 days before.',
    )
    expect(s(100, compareTotals(100, 0))).toBe(
      'You spent R1. You logged nothing in the 30 days before.',
    )
    expect(s(0, compareTotals(0, 0))).toBe('You have not logged any spending in this range.')
  })
  it('calls the 365 day range the year', () => {
    expect(s(100, compareTotals(200, 100), 365)).toContain('than the year before')
  })
})
