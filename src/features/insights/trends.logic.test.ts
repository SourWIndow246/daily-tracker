import { describe, expect, it } from 'vitest'
import { emptyData } from './insights.logic'
import { spendByDay } from './trends.logic'

describe('spendByDay', () => {
  it('sums per day, skips deleted and out-of-range rows', () => {
    const data = emptyData()
    const base = { deletedAt: null } as const
    data.expenses = [
      { ...base, date: '2026-03-02', amount: 500 },
      { ...base, date: '2026-03-02', amount: 250 },
      { ...base, date: '2026-03-03', amount: 100, deletedAt: 1 },
      { ...base, date: '2026-02-01', amount: 900 },
    ] as unknown as typeof data.expenses
    expect(spendByDay({ from: '2026-03-01', to: '2026-03-05' }, data)).toEqual([
      { date: '2026-03-02', value: 750 },
    ])
  })
})
