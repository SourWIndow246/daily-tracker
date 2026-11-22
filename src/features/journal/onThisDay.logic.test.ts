import { describe, expect, it } from 'vitest'
import type { JournalEntry } from '@/core/types'
import { onThisDay, sameDayBack } from './onThisDay.logic'

const entry = (
  date: string,
  body = 'Wrote something',
  deletedAt: number | null = null,
): JournalEntry => ({
  id: date,
  userId: null,
  createdAt: 0,
  updatedAt: 0,
  deletedAt,
  dirty: 0,
  date,
  body,
})

describe('sameDayBack', () => {
  it('keeps the day of the month', () => {
    expect(sameDayBack('2026-11-22', 1)).toBe('2026-10-22')
    expect(sameDayBack('2026-11-22', 6)).toBe('2026-05-22')
    expect(sameDayBack('2026-11-22', 12)).toBe('2025-11-22')
  })
  it('clamps to the end of a shorter month', () => {
    expect(sameDayBack('2026-03-31', 1)).toBe('2026-02-28')
    expect(sameDayBack('2024-03-31', 1)).toBe('2024-02-29')
    expect(sameDayBack('2026-08-31', 6)).toBe('2026-02-28')
    expect(sameDayBack('2025-05-31', 1)).toBe('2025-04-30')
  })
  it('handles Feb 29 a year back and January rollbacks', () => {
    expect(sameDayBack('2024-02-29', 12)).toBe('2023-02-28')
    expect(sameDayBack('2026-01-15', 1)).toBe('2025-12-15')
    expect(sameDayBack('2026-02-28', 12)).toBe('2025-02-28')
  })
})

describe('onThisDay', () => {
  it('finds entries for each look-back, nearest first', () => {
    const rows = [
      entry('2025-11-22'),
      entry('2026-10-22'),
      entry('2026-05-22'),
      entry('2026-05-21'),
    ]
    expect(onThisDay('2026-11-22', rows).map((i) => [i.label, i.date])).toEqual([
      ['A month ago', '2026-10-22'],
      ['6 months ago', '2026-05-22'],
      ['A year ago', '2025-11-22'],
    ])
  })
  it('skips empty and deleted entries, and returns nothing without a match', () => {
    expect(
      onThisDay('2026-11-22', [entry('2026-10-22', '  \n'), entry('2025-11-22', 'x', 5)]),
    ).toEqual([])
    expect(onThisDay('2026-11-22', [])).toEqual([])
  })
  it('matches a month-end look-back', () => {
    const items = onThisDay('2026-03-31', [entry('2026-02-28')])
    expect(items).toHaveLength(1)
    expect(items[0]?.label).toBe('A month ago')
  })
})
