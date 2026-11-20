import { describe, expect, it } from 'vitest'
import { firstLogDate, heatmapSpan } from './heatmapRange'

// 2026-03-04 is a Wednesday.
const today = '2026-03-04'

describe('heatmapSpan', () => {
  it('is null with no data', () => {
    expect(heatmapSpan(null, today, 1)).toBeNull()
  })

  it('shows at least five weeks for a first log 3 days ago', () => {
    expect(heatmapSpan('2026-03-01', today, 1)).toEqual({ start: '2026-02-02', weeks: 5 })
  })

  it('starts at the week of the first log for a 2-month history', () => {
    // Mon 2026-01-05 week start; 9 weeks to the week of Mar 2.
    expect(heatmapSpan('2026-01-07', today, 1)).toEqual({ start: '2026-01-05', weeks: 9 })
  })

  it('caps at one year of weeks', () => {
    const span = heatmapSpan('2024-01-01', today, 1)
    expect(span).toEqual({ start: '2025-03-03', weeks: 53 })
  })

  it('respects weekStartsOn', () => {
    // First log on Sunday 2026-01-04: Sunday-start week begins that day, Monday-start the Monday before.
    expect(heatmapSpan('2026-01-04', today, 0)).toEqual({ start: '2026-01-04', weeks: 9 })
    expect(heatmapSpan('2026-01-04', today, 1)).toEqual({ start: '2025-12-29', weeks: 10 })
  })

  it('treats a future first log as today', () => {
    expect(heatmapSpan('2026-04-01', today, 1)?.weeks).toBe(5)
  })
})

describe('firstLogDate', () => {
  it('returns the earliest key or null', () => {
    expect(firstLogDate({})).toBeNull()
    expect(firstLogDate({ '2026-03-02': 1, '2026-01-09': 0.5 })).toBe('2026-01-09')
  })
})
