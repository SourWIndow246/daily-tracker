import { describe, expect, it } from 'vitest'
import type { Expense, JournalEntry, Task } from '@/core/types'
import { search, snippet, type SearchData } from './search.logic'

const base = (id: string) => ({
  id,
  userId: null,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  dirty: 0 as const,
})
const data: SearchData = {
  tasks: [
    { ...base('t1'), title: 'Buy chai masala', dueDate: null, priority: 2, doneAt: null } as Task,
    {
      ...base('t2'),
      title: 'Call the bank',
      dueDate: '2026-12-02',
      priority: 2,
      doneAt: 5,
    } as Task,
  ],
  expenses: [
    {
      ...base('e1'),
      date: '2026-12-01',
      amount: 2050,
      category: 'Food',
      note: 'Chai at work',
    } as Expense,
    { ...base('e2'), date: '2026-12-03', amount: 30000, category: 'Food' } as Expense,
  ],
  incomes: [],
  journal: [{ ...base('j1'), date: '2026-12-04', body: 'Had CHAI with Alex' } as JournalEntry],
  workouts: [],
  moodLogs: [],
}
const ids = (q: string) => search(data, q).map((h) => h.row.id)

describe('search', () => {
  it('finds every kind whatever the capitals, newest first and undated last', () => {
    expect(ids('chai')).toEqual(['j1', 'e1', 't1'])
  })
  it('wants every word, in any order, and finds amounts', () => {
    expect(ids('work chai')).toEqual(['e1'])
    expect(ids('20.5')).toEqual(['e1'])
    expect(ids('300')).toEqual(['e2'])
    for (const shown of ['₹20.50', '20.50', '₹20.5']) expect(ids(shown)).toEqual(['e1'])
  })
  it('finds nothing for blanks', () => expect(ids('  ')).toEqual([]))
  it('shows the part of a long text that matches', () => {
    const long = `${'word '.repeat(60)}needle ${'word '.repeat(60)}`
    expect(snippet(long, 'needle')).toContain('needle')
    expect(snippet(long, 'needle').startsWith('… ')).toBe(true)
    expect(snippet('short needle', 'needle')).toBe('short needle')
  })
})
