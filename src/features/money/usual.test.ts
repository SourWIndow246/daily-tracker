import { describe, expect, it } from 'vitest'
import type { Expense } from '@/core/types'
import { leftPerDay, usualExpenses } from './logic'

let at = 0
const spent = (date: string, amount: number, note?: string, recurringId?: string): Expense => ({
  ...{ id: `e${++at}`, userId: null, createdAt: at, updatedAt: at, deletedAt: null, dirty: 0 },
  ...{
    date,
    amount,
    category: 'Food',
    ...(note ? { note } : {}),
    ...(recurringId ? { recurringId } : {}),
  },
})

describe('leftPerDay', () => {
  it('shares what is left over the days to come, today included, in whole rupees', () => {
    expect(leftPerDay(100000, 0, '2026-12-22')).toBe(10000)
    expect(leftPerDay(100000, 50000, '2026-12-29')).toBe(16600)
    expect(leftPerDay(100000, 50000, '2026-12-31')).toBe(50000)
    expect(leftPerDay(100, 500, '2026-12-01')).toBe(0)
  })
})

describe('usualExpenses', () => {
  it('lists what is repeated, the most frequent first', () => {
    const rows = [
      ...[
        spent('2026-12-01', 2000, 'Chai'),
        spent('2026-12-02', 2000, 'chai'),
        spent('2026-12-03', 2000, 'Chai'),
      ],
      ...[spent('2026-12-01', 9000), spent('2026-12-05', 9000), spent('2026-12-05', 777, 'Once')],
      ...[spent('2026-11-01', 5000, 'Rent', 'r'), spent('2026-12-01', 5000, 'Rent', 'r')],
      ...[spent('2026-08-01', 100, 'Old'), spent('2026-08-02', 100, 'Old')],
    ]
    expect(usualExpenses(rows, '2026-12-10')).toEqual([
      { amount: 2000, category: 'Food', note: 'Chai' },
      { amount: 9000, category: 'Food', note: '' },
    ])
  })
})
