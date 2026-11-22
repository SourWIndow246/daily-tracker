import { describe, expect, it } from 'vitest'
import {
  clampCount,
  countOnDay,
  countPatch,
  countStats,
  formatAverage,
  isCountDone,
  isCountHabit,
  parseTargetFields,
  progressLabel,
  progressText,
  quickIncrements,
  stepFor,
} from './habits.count'

const habit = {
  id: 'h1',
  target: 20,
  unit: 'pages',
  createdAt: new Date('2026-01-01T09:00:00').getTime(),
}
const log = (date: string, count: number | undefined, done = false, habitId = 'h1') => ({
  habitId,
  date,
  done,
  count,
  deletedAt: null,
})

describe('isCountHabit', () => {
  it('needs a target of at least 2', () => {
    expect(isCountHabit({ target: 20 })).toBe(true)
    expect(isCountHabit({ target: 2 })).toBe(true)
    expect(isCountHabit({ target: 1 })).toBe(false)
    expect(isCountHabit({})).toBe(false)
  })
})

describe('stepFor', () => {
  it.each([
    [2, 1],
    [20, 1],
    [39, 1],
    [40, 2],
    [100, 5],
    [200, 10],
    [1000, 50],
    [8000, 200],
    [10000, 500],
    [100000, 5000],
  ])('target %i steps by %i', (target, step) => {
    expect(stepFor(target)).toBe(step)
  })
  it('never exceeds the target', () => {
    for (const t of [2, 3, 7, 20, 99, 500, 12345, 100000]) expect(stepFor(t)).toBeLessThanOrEqual(t)
  })
})

describe('quickIncrements', () => {
  it('offers the step and bigger multiples that fit under the target', () => {
    expect(quickIncrements(20)).toEqual([1, 5, 10])
    expect(quickIncrements(10000)).toEqual([500, 2500, 5000])
    expect(quickIncrements(2)).toEqual([1])
  })
})

describe('done-ness', () => {
  it('is done at or above the target', () => {
    expect(isCountDone(19, 20)).toBe(false)
    expect(isCountDone(20, 20)).toBe(true)
    expect(isCountDone(25, 20)).toBe(true)
  })
  it('countPatch keeps done in step with count and clamps', () => {
    expect(countPatch(12, 20)).toEqual({ count: 12, done: false })
    expect(countPatch(20, 20)).toEqual({ count: 20, done: true })
    expect(countPatch(-5, 20)).toEqual({ count: 0, done: false })
    expect(countPatch(2_000_000, 20).count).toBe(1_000_000)
    expect(clampCount(Number.NaN)).toBe(0)
  })
})

describe('countOnDay', () => {
  it('reads the day count, ignoring other days, habits and deleted logs', () => {
    const logs = [
      log('2026-03-01', 7),
      log('2026-03-02', 9),
      log('2026-03-01', 15, false, 'other'),
      { ...log('2026-03-01', 18), deletedAt: 5 },
    ]
    expect(countOnDay(habit, logs, '2026-03-01')).toBe(7)
    expect(countOnDay(habit, logs, '2026-03-03')).toBe(0)
  })
  it('treats a done log with no count as the full target', () => {
    expect(countOnDay(habit, [log('2026-03-01', undefined, true)], '2026-03-01')).toBe(20)
    expect(countOnDay(habit, [log('2026-03-01', undefined, false)], '2026-03-01')).toBe(0)
  })
  it('takes the highest count if sync left duplicate logs', () => {
    expect(countOnDay(habit, [log('2026-03-01', 4), log('2026-03-01', 9)], '2026-03-01')).toBe(9)
  })
})

describe('labels', () => {
  it('formats progress for display and for screen readers', () => {
    expect(progressText(12, 20, 'pages')).toBe('12 / 20 pages')
    expect(progressLabel(12, 20, 'pages')).toBe('12 of 20 pages')
    expect(progressLabel(5, 10)).toBe('5 of 10')
    expect(progressText(500, 10000, 'steps')).toBe('500 / 10,000 steps')
  })
})

describe('countStats', () => {
  const today = '2026-03-10'
  it('averages over the window counting empty days, and finds the best day', () => {
    const logs = [log('2026-03-10', 20, true), log('2026-03-09', 10), log('2026-03-08', 30, true)]
    const s = countStats(habit, logs, today, 10)
    expect(s.days).toBe(10)
    expect(s.average).toBe(6)
    expect(s.best).toEqual({ date: '2026-03-08', count: 30 })
  })
  it('does not count days before the habit existed', () => {
    const young = { ...habit, createdAt: new Date('2026-03-08T09:00:00').getTime() }
    const s = countStats(young, [log('2026-03-09', 6)], today, 30)
    expect(s.days).toBe(3)
    expect(s.average).toBe(2)
  })
  it('leaves rest days out of the average unless something was logged on them', () => {
    const young = { ...habit, createdAt: new Date('2026-03-08T09:00:00').getTime() }
    const rest = (d: string) => d === '2026-03-08' || d === '2026-03-09'
    const s = countStats(young, [log('2026-03-09', 6), log('2026-03-10', 10)], today, 30, rest)
    expect(s.days).toBe(2)
    expect(s.average).toBe(8)
  })
  it('has no best day when nothing was logged', () => {
    expect(countStats(habit, [], today).best).toBeNull()
    expect(countStats(habit, [], today).average).toBe(0)
  })
  it('formats averages with at most one decimal', () => {
    expect(formatAverage(6)).toBe('6')
    expect(formatAverage(12.46)).toBe('12.5')
    expect(formatAverage(12000)).toBe('12,000')
  })
})

describe('parseTargetFields', () => {
  it('is empty when tracking is off', () => {
    expect(parseTargetFields({ on: false, target: 'junk', unit: 'x' })).toEqual({ ok: true })
  })
  it('accepts a target and trims the unit', () => {
    expect(parseTargetFields({ on: true, target: '10,000', unit: '  steps ' })).toEqual({
      ok: true,
      target: 10000,
      unit: 'steps',
    })
    expect(parseTargetFields({ on: true, target: '20', unit: ' ' })).toEqual({
      ok: true,
      target: 20,
    })
  })
  it.each(['', '1', '0', '1.5', 'abc', '100001', '-4'])('rejects target %j', (t) => {
    const r = parseTargetFields({ on: true, target: t, unit: '' })
    expect(r.ok).toBe(false)
  })
  it('rejects a unit over 24 characters', () => {
    const r = parseTargetFields({ on: true, target: '20', unit: 'x'.repeat(25) })
    expect(r).toMatchObject({ ok: false, field: 'unit' })
  })
})
