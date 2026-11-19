import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  addDays,
  fromKey,
  hoursBetween,
  monthRange,
  rangeKeys,
  todayKey,
  toKey,
  weekRange,
} from './dates'

beforeAll(() => {
  // A DST timezone makes "midnight + 24h" bugs visible.
  vi.stubEnv('TZ', 'America/New_York')
})
afterEach(() => vi.useRealTimers())

describe('toKey / fromKey', () => {
  it('formats local calendar dates, not UTC', () => {
    expect(toKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(toKey(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31')
  })
  it('round-trips', () => {
    expect(toKey(fromKey('2026-02-28'))).toBe('2026-02-28')
  })
  it('fromKey returns local midnight', () => {
    const d = fromKey('2026-03-08')
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 8, 0])
  })
  it('rejects malformed keys', () => {
    expect(() => fromKey('2026-13-01')).toThrow()
    expect(() => fromKey('nope')).toThrow()
    expect(() => fromKey('2026-02-30')).toThrow()
  })
})

describe('todayKey', () => {
  it('uses local time late in the evening', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 5, 10, 23, 30))
    expect(todayKey()).toBe('2026-06-10')
  })
})

describe('addDays', () => {
  it('moves across month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
  })
  it('is DST-safe', () => {
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08')
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09')
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02')
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02')
  })
})

describe('rangeKeys', () => {
  it('is inclusive', () => {
    expect(rangeKeys('2026-02-27', '2026-03-02')).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ])
  })
  it('returns each calendar day across a DST change exactly once', () => {
    const keys = rangeKeys('2026-03-07', '2026-03-10')
    expect(keys).toEqual(['2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10'])
    const fall = rangeKeys('2026-10-31', '2026-11-02')
    expect(fall).toEqual(['2026-10-31', '2026-11-01', '2026-11-02'])
  })
  it('handles a single day and an inverted range', () => {
    expect(rangeKeys('2026-05-05', '2026-05-05')).toEqual(['2026-05-05'])
    expect(rangeKeys('2026-05-06', '2026-05-05')).toEqual([])
  })
})

describe('weekRange', () => {
  it('starts on Monday when weekStartsOn is 1', () => {
    // 2026-06-10 is a Wednesday
    expect(weekRange('2026-06-10', 1)).toEqual({ from: '2026-06-08', to: '2026-06-14' })
  })
  it('starts on Sunday when weekStartsOn is 0', () => {
    expect(weekRange('2026-06-10', 0)).toEqual({ from: '2026-06-07', to: '2026-06-13' })
  })
  it('keeps a Sunday inside the preceding Monday-start week', () => {
    expect(weekRange('2026-06-14', 1)).toEqual({ from: '2026-06-08', to: '2026-06-14' })
  })
  it('keeps a Sunday as the first day of a Sunday-start week', () => {
    expect(weekRange('2026-06-14', 0)).toEqual({ from: '2026-06-14', to: '2026-06-20' })
  })
})

describe('monthRange', () => {
  it('covers the whole month', () => {
    expect(monthRange('2026-06-10')).toEqual({ from: '2026-06-01', to: '2026-06-30' })
    expect(monthRange('2026-12-31')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })
  it('handles leap years', () => {
    expect(monthRange('2028-02-10').to).toBe('2028-02-29')
    expect(monthRange('2026-02-10').to).toBe('2026-02-28')
  })
})

describe('hoursBetween', () => {
  it('same-day span', () => {
    expect(hoursBetween('06:00', '14:30')).toBe(8.5)
  })
  it('overnight span', () => {
    expect(hoursBetween('23:00', '07:00')).toBe(8)
    expect(hoursBetween('22:45', '06:15')).toBe(7.5)
  })
  it('midnight bedtime', () => {
    expect(hoursBetween('00:00', '08:00')).toBe(8)
  })
  it('treats identical times as zero hours', () => {
    expect(hoursBetween('07:00', '07:00')).toBe(0)
  })
  it('rounds to two decimals', () => {
    expect(hoursBetween('23:00', '06:20')).toBe(7.33)
  })
  it('rejects malformed times', () => {
    expect(() => hoursBetween('25:00', '07:00')).toThrow()
    expect(() => hoursBetween('7am', '07:00')).toThrow()
  })
})
