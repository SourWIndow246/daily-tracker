import { describe, expect, it } from 'vitest'
import type { BadHabit, BadHabitLog } from '@/core/types'
import {
  bestStreak,
  canLogDate,
  cleanDates,
  cleanInLast,
  currentStreak,
  dayPhrase,
  loggableDays,
  logDateFor,
  recentDays,
  statsFor,
} from './badHabits.logic'

const set = (...d: string[]) => new Set(d)
const T = '2026-03-10'

describe('currentStreak', () => {
  it('is 0 with nothing logged', () => {
    expect(currentStreak(set(), T)).toBe(0)
  })
  it('counts consecutive days ending today', () => {
    expect(currentStreak(set('2026-03-08', '2026-03-09', T), T)).toBe(3)
  })
  it('lets the run end yesterday while today is still open', () => {
    expect(currentStreak(set('2026-03-08', '2026-03-09'), T)).toBe(2)
  })
  it('ends when both today and yesterday are open', () => {
    expect(currentStreak(set('2026-03-07', '2026-03-08'), T)).toBe(0)
  })
  it('stops at a gap', () => {
    expect(currentStreak(set('2026-03-05', '2026-03-08', '2026-03-09', T), T)).toBe(3)
  })
  it('ignores days after today', () => {
    expect(currentStreak(set('2026-03-11', '2026-03-12'), T)).toBe(0)
  })
  it('crosses month, year and leap-day edges', () => {
    expect(currentStreak(set('2026-02-27', '2026-02-28', '2026-03-01'), '2026-03-01')).toBe(3)
    expect(currentStreak(set('2023-12-31', '2024-01-01'), '2024-01-01')).toBe(2)
    expect(currentStreak(set('2024-02-28', '2024-02-29', '2024-03-01'), '2024-03-01')).toBe(3)
  })
  it('is not thrown off by a daylight-saving change', () => {
    expect(currentStreak(set('2026-03-28', '2026-03-29', '2026-03-30'), '2026-03-30')).toBe(3)
    expect(currentStreak(set('2026-10-24', '2026-10-25', '2026-10-26'), '2026-10-26')).toBe(3)
  })
})

describe('bestStreak', () => {
  it('is 0 with nothing logged', () => {
    expect(bestStreak(set(), T)).toBe(0)
  })
  it('finds the longest run, not the current one', () => {
    const days = ['2026-02-01', '2026-02-02', '2026-02-03', '2026-02-04', '2026-03-09', T]
    expect(bestStreak(set(...days), T)).toBe(4)
  })
  it('counts a single day as 1', () => {
    expect(bestStreak(set('2026-01-01'), T)).toBe(1)
  })
  it('ignores days after today', () => {
    expect(bestStreak(set('2026-03-11', '2026-03-12', '2026-03-13'), T)).toBe(0)
  })
  it('crosses a year boundary', () => {
    expect(bestStreak(set('2025-12-30', '2025-12-31', '2026-01-01'), T)).toBe(3)
  })
})

describe('recentDays and cleanInLast', () => {
  it('lists 30 days oldest to newest, ending today', () => {
    const days = recentDays(set(T), T)
    expect(days).toHaveLength(30)
    expect(days[0]?.date).toBe('2026-02-09')
    expect(days[29]).toEqual({ date: T, clean: true })
  })
  it('counts only clean days inside the window', () => {
    // 2026-02-08 is 30 days back, so it falls outside the 30-day window.
    expect(cleanInLast(set('2026-02-08', '2026-02-09', '2026-03-01', T), T)).toBe(3)
    expect(cleanInLast(set('2026-02-08', '2026-02-09', '2026-03-01', T), T, 7)).toBe(1)
  })
  it('does not count future days', () => {
    expect(cleanInLast(set('2026-03-11'), T)).toBe(0)
  })
})

describe('which days can be logged', () => {
  it('allows today and the 7 days before, nothing else', () => {
    expect(canLogDate(T, T)).toBe(true)
    expect(canLogDate('2026-03-03', T)).toBe(true)
    expect(canLogDate('2026-03-02', T)).toBe(false)
    expect(canLogDate('2026-03-11', T)).toBe(false)
  })
  it('falls back to today for a day outside the window', () => {
    expect(logDateFor('2026-03-05', T)).toBe('2026-03-05')
    expect(logDateFor('2026-01-01', T)).toBe(T)
    expect(logDateFor('2026-03-12', T)).toBe(T)
  })
  it('lists 8 days, oldest first', () => {
    const days = loggableDays(T)
    expect(days).toHaveLength(8)
    expect(days[0]).toBe('2026-03-03')
    expect(days[7]).toBe(T)
  })
  it('words the day for labels', () => {
    expect(dayPhrase(T, T)).toBe('today')
    expect(dayPhrase('2026-03-08', T)).toBe('on Sun 8 Mar')
  })
})

const habit = (id: string): BadHabit => ({
  id,
  userId: null,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  dirty: 0,
  name: id,
  archived: false,
  order: 0,
})
const log = (badHabitId: string, date: string, clean = true): BadHabitLog => ({
  id: `${badHabitId}${date}${clean}`,
  userId: null,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  dirty: 0,
  badHabitId,
  date,
  clean,
})

describe('cleanDates and statsFor', () => {
  it('keeps only the habit asked for and only clean days, tolerating twins', () => {
    const logs = [log('a', T), log('a', T), log('a', '2026-03-09', false), log('b', '2026-03-09')]
    expect([...cleanDates(logs, 'a')]).toEqual([T])
  })
  it('puts it together for one habit', () => {
    const logs = [
      log('a', T),
      log('a', '2026-03-09'),
      log('a', '2026-03-01'),
      log('b', '2026-03-08'),
    ]
    const s = statsFor(habit('a'), logs, T, T)
    expect(s).toMatchObject({ clean: true, streak: 2, best: 2, last30: 3 })
    expect(s.strip).toHaveLength(30)
  })
  it('reports clean for the viewed day, not today', () => {
    const logs = [log('a', '2026-03-08')]
    expect(statsFor(habit('a'), logs, '2026-03-08', T).clean).toBe(true)
    expect(statsFor(habit('a'), logs, T, T).clean).toBe(false)
  })
})
