import { describe, expect, it } from 'vitest'
import { formatMinutes, perTask, totals } from './focus.stats'

// Wed 2026-03-11; with Monday weeks the week is 03-09 .. 03-15.
const TODAY = '2026-03-11'
const S = [
  { date: '2026-03-11', minutes: 25, taskId: 'a' },
  { date: '2026-03-11', minutes: 25, taskId: null },
  { date: '2026-03-09', minutes: 100, taskId: 'a' },
  { date: '2026-03-08', minutes: 60, taskId: 'b' },
  { date: '2026-03-16', minutes: 40, taskId: 'b' },
]

describe('focus stats', () => {
  it('totals today and this week', () => {
    expect(totals(S, TODAY, 1)).toEqual({ today: 50, week: 150 })
  })

  it('respects the week start', () => {
    // Sunday weeks: 03-08 .. 03-14 picks up the Sunday session too.
    expect(totals(S, TODAY, 0)).toEqual({ today: 50, week: 210 })
  })

  it('sums per task and leaves free sessions out', () => {
    const m = perTask(S)
    expect(m.get('a')).toBe(125)
    expect(m.get('b')).toBe(100)
    expect(m.size).toBe(2)
  })

  it('formats minutes', () => {
    expect(formatMinutes(0)).toBe('0 min')
    expect(formatMinutes(50)).toBe('50 min')
    expect(formatMinutes(60)).toBe('1 h')
    expect(formatMinutes(200)).toBe('3 h 20 min')
  })
})
