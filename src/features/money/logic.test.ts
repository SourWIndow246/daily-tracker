import { describe, expect, it } from 'vitest'
import type { Budget, Expense } from '@/core/types'
import {
  allCategories,
  budgetStatus,
  categoryColor,
  DEFAULT_CATEGORIES,
  groupByDay,
  monthTotal,
  parseAmount,
  sumBudgets,
  toAmountInput,
  totalsByCategory,
} from './logic'

const ex = (date: string, amount: number, category = 'Food'): Expense =>
  ({ id: `${date}-${amount}-${category}`, date, amount, category }) as Expense

describe('parseAmount', () => {
  it('converts rupees to paise', () => {
    expect(parseAmount('12.50')).toBe(1250)
    expect(parseAmount('12')).toBe(1200)
    expect(parseAmount(' 0.07 ')).toBe(7)
    expect(parseAmount('1,250.5')).toBe(125050)
  })
  it('avoids float drift', () => {
    expect(parseAmount('19.99')).toBe(1999)
    expect(parseAmount('1.15')).toBe(115)
  })
  it('rejects negatives, NaN, junk and empty', () => {
    expect(parseAmount('-5')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('1.234')).toBeNull()
    expect(parseAmount('1e3')).toBeNull()
    expect(parseAmount('NaN')).toBeNull()
  })
  it('rejects zero and anything above 10,000,000.00', () => {
    expect(parseAmount('0')).toBeNull()
    expect(parseAmount('10000000')).toBe(1_000_000_000)
    expect(parseAmount('10000000.01')).toBeNull()
  })
  it('allows zero when asked (budget limits)', () => {
    expect(parseAmount('0', { allowZero: true })).toBe(0)
  })
})

describe('toAmountInput', () => {
  it('turns paise back into an editable string', () => {
    expect(toAmountInput(1250)).toBe('12.50')
    expect(toAmountInput(1200)).toBe('12')
    expect(toAmountInput(7)).toBe('0.07')
  })
})

describe('totals', () => {
  const rows = [
    ex('2026-03-01', 1000),
    ex('2026-03-31', 500, 'Bills'),
    ex('2026-04-01', 900),
    ex('2026-03-15', 250),
  ]
  it('monthTotal sums only the month of the given date', () => {
    expect(monthTotal(rows, '2026-03-20')).toBe(1750)
    expect(monthTotal(rows, '2026-04-02')).toBe(900)
    expect(monthTotal([], '2026-04-02')).toBe(0)
  })
  it('totalsByCategory sorts largest first', () => {
    expect(totalsByCategory(rows)).toEqual([
      { category: 'Food', total: 2150 },
      { category: 'Bills', total: 500 },
    ])
  })
})

describe('budgetStatus', () => {
  const b = (limit: number) => ({ monthlyLimit: limit }) as Budget
  it('is ok under 80%', () => expect(budgetStatus(b(1000), 799)).toBe('ok'))
  it('is near from 80% up to the limit', () => {
    expect(budgetStatus(b(1000), 800)).toBe('near')
    expect(budgetStatus(b(1000), 1000)).toBe('near')
  })
  it('is over above the limit', () => expect(budgetStatus(b(1000), 1001)).toBe('over'))
  it('treats a zero limit as over once anything is spent', () => {
    expect(budgetStatus(b(0), 0)).toBe('ok')
    expect(budgetStatus(b(0), 1)).toBe('over')
  })
})

describe('sumBudgets', () => {
  it('adds the limits', () => {
    expect(sumBudgets([{ monthlyLimit: 100 }, { monthlyLimit: 250 }] as Budget[])).toBe(350)
  })
})

describe('groupByDay', () => {
  it('groups newest day first with daily totals', () => {
    const groups = groupByDay([ex('2026-03-01', 100), ex('2026-03-03', 200), ex('2026-03-01', 50)])
    expect(groups.map((g) => g.date)).toEqual(['2026-03-03', '2026-03-01'])
    expect(groups[1]?.total).toBe(150)
    expect(groups[1]?.items).toHaveLength(2)
  })
})

describe('allCategories', () => {
  it('starts with the defaults and appends custom ones once', () => {
    const cats = allCategories([ex('2026-03-01', 1, 'Pets'), ex('2026-03-01', 1, 'Food')], [])
    expect(cats.slice(0, DEFAULT_CATEGORIES.length)).toEqual([...DEFAULT_CATEGORIES])
    expect(cats).toContain('Pets')
    expect(cats.filter((c) => c === 'Food')).toHaveLength(1)
  })
})

describe('categoryColor', () => {
  it('gives each default category its own colour', () => {
    const colours = DEFAULT_CATEGORIES.map((c) => categoryColor(c))
    expect(new Set(colours).size).toBe(DEFAULT_CATEGORIES.length)
  })

  it('is stable for custom categories, ignoring case', () => {
    expect(categoryColor('Pets')).toBe(categoryColor('pets'))
    expect(typeof categoryColor('Pets')).toBe('string')
  })
})
