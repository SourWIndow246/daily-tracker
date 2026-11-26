import { describe, expect, it } from 'vitest'
import type { Expense, Income } from '@/core/types'
import { allCategories, monthTotal, totalsByCategory } from './logic'
import {
  allSources,
  flowLedger,
  flowTotals,
  monthFlow,
  signedMoney,
  signedNet,
} from './flow.logic'

const base = { userId: null, updatedAt: 1, deletedAt: null, dirty: 0 as const }
let n = 0
const exp = (date: string, amount: number, extra: Partial<Expense> = {}): Expense => ({
  ...base,
  id: `e${++n}`,
  createdAt: n,
  date,
  amount,
  category: 'Food',
  ...extra,
})
const inc = (date: string, amount: number, extra: Partial<Income> = {}): Income => ({
  ...base,
  id: `i${++n}`,
  createdAt: n,
  date,
  amount,
  source: 'Salary',
  ...extra,
})

describe('flowTotals', () => {
  it('is credit minus debit, with a negative net when more went out', () => {
    expect(flowTotals([exp('2026-03-02', 30000)], [inc('2026-03-01', 100000)])).toEqual({
      credit: 100000,
      debit: 30000,
      net: 70000,
    })
    expect(flowTotals([exp('2026-03-02', 30000)], [])).toEqual({
      credit: 0,
      debit: 30000,
      net: -30000,
    })
    expect(flowTotals([], [])).toEqual({ credit: 0, debit: 0, net: 0 })
  })
})

describe('monthFlow', () => {
  it('counts only rows in the anchor month, edges included', () => {
    const expenses = [
      exp('2026-02-28', 1),
      exp('2026-03-01', 200),
      exp('2026-03-31', 300),
      exp('2026-04-01', 9),
    ]
    const incomes = [
      inc('2026-02-28', 7),
      inc('2026-03-01', 1000),
      inc('2026-03-31', 500),
      inc('2026-04-01', 9),
    ]
    expect(monthFlow(expenses, incomes, '2026-03-15')).toEqual({
      credit: 1500,
      debit: 500,
      net: 1000,
    })
  })
})

describe('flowLedger', () => {
  it('lists days newest first with per-day credit, debit, net and a running net', () => {
    const days = flowLedger(
      [exp('2026-03-02', 400), exp('2026-03-05', 100)],
      [inc('2026-03-01', 1000), inc('2026-03-05', 250)],
    )
    expect(days.map((d) => d.date)).toEqual(['2026-03-05', '2026-03-02', '2026-03-01'])
    expect(days.map((d) => [d.credit, d.debit, d.net, d.running])).toEqual([
      [250, 100, 150, 750],
      [0, 400, -400, 600],
      [1000, 0, 1000, 1000],
    ])
  })

  it('marks each entry credit or debit and labels by note, then source or category', () => {
    const [day] = flowLedger(
      [exp('2026-03-05', 100, { note: 'Tea', category: 'Food', createdAt: 1 })],
      [inc('2026-03-05', 250, { source: 'Refund', createdAt: 2 })],
    )
    expect(day?.entries.map((e) => [e.kind, e.amount, e.label, e.detail])).toEqual([
      ['credit', 250, 'Refund', undefined],
      ['debit', 100, 'Tea', 'Food'],
    ])
  })

  it('is empty with no rows', () => {
    expect(flowLedger([], [])).toEqual([])
  })
})

describe('signs as text', () => {
  it('prefixes + for credits and a real minus for debits', () => {
    expect(signedMoney(120000, 'credit')).toBe('+₹1,200')
    expect(signedMoney(30050, 'debit')).toBe('−₹300.50')
    expect(signedNet(500)).toBe('+₹5')
    expect(signedNet(-12000)).toBe('−₹120')
    expect(signedNet(0)).toBe('₹0')
  })
})

describe('allSources', () => {
  it('lists defaults then custom sources once', () => {
    const list = allSources([
      inc('2026-03-01', 1, { source: 'Rent' }),
      inc('2026-03-02', 1, { source: 'Rent' }),
      inc('2026-03-02', 1),
    ])
    expect(list.slice(0, 2)).toEqual(['Salary', 'Freelance'])
    expect(list.filter((s) => s === 'Rent')).toHaveLength(1)
    expect(list.filter((s) => s === 'Salary')).toHaveLength(1)
  })
})

describe('income never changes spending', () => {
  it('leaves every spending helper exactly as it was', () => {
    const expenses = [exp('2026-03-02', 400), exp('2026-03-05', 100, { category: 'Fun' })]
    const before = {
      month: monthTotal(expenses, '2026-03-10'),
      cats: totalsByCategory(expenses),
      all: allCategories(expenses, []),
    }
    // Incomes are a separate list of a separate type: the spending helpers cannot see them, and
    // the flow calculations never mutate the expense rows.
    const incomes = [inc('2026-03-02', 999999, { source: 'Fun' }), inc('2026-03-05', 5)]
    const snapshot = JSON.stringify(expenses)
    flowTotals(expenses, incomes)
    flowLedger(expenses, incomes)
    expect(JSON.stringify(expenses)).toBe(snapshot)
    expect(monthTotal(expenses, '2026-03-10')).toBe(before.month)
    expect(totalsByCategory(expenses)).toEqual(before.cats)
    expect(allCategories(expenses, [])).toEqual(before.all)
    expect(before.month).toBe(500)
  })
})
