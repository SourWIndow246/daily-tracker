import { describe, expect, it } from 'vitest'
import type { MoodLog, SleepLog, WaterLog, Workout } from '@/core/types'
import {
  averageMood,
  describeImpact,
  goalSummary,
  avgSleep,
  sleepDebt,
  tagMoodImpact,
  waterStreak,
  workoutMinutesByWeek,
} from './health.logic'

const mood = (date: string, m: number, tags: string[] = []) =>
  ({ date, mood: m, energy: 3, tags }) as MoodLog
const sleep = (date: string, hours: number) => ({ date, hours }) as SleepLog
const water = (date: string, glasses: number) => ({ date, glasses }) as WaterLog
const workout = (date: string, minutes: number) => ({ date, minutes }) as Workout

describe('averageMood', () => {
  it('is null for no logs', () => expect(averageMood([])).toBeNull())
  it('averages mood', () =>
    expect(averageMood([mood('2026-01-01', 2), mood('2026-01-02', 5)])).toBe(3.5))
})

describe('avgSleep', () => {
  it('is null for no logs', () => expect(avgSleep([])).toBeNull())
  it('averages hours', () => expect(avgSleep([sleep('a', 6), sleep('b', 8)])).toBe(7))
})

describe('sleepDebt', () => {
  it('is 0 for no logs', () => expect(sleepDebt([], 8)).toBe(0))
  it('sums only shortfalls', () =>
    expect(sleepDebt([sleep('a', 6), sleep('b', 9), sleep('c', 7.5)], 8)).toBe(2.5))
})

describe('waterStreak', () => {
  const goal = 8
  it('is 0 with no logs', () => expect(waterStreak([], goal, '2026-01-10')).toBe(0))
  it('counts consecutive days ending on the end date', () =>
    expect(
      waterStreak(
        [water('2026-01-10', 8), water('2026-01-09', 9), water('2026-01-08', 8)],
        goal,
        '2026-01-10',
      ),
    ).toBe(3))
  it('does not break the streak while today is still in progress', () =>
    expect(
      waterStreak(
        [water('2026-01-10', 3), water('2026-01-09', 8), water('2026-01-08', 8)],
        goal,
        '2026-01-10',
      ),
    ).toBe(2))
  it('stops at a gap', () =>
    expect(waterStreak([water('2026-01-10', 8), water('2026-01-08', 8)], goal, '2026-01-10')).toBe(
      1,
    ))
  it('is 0 when yesterday missed the goal and today has not met it', () =>
    expect(waterStreak([water('2026-01-09', 2)], goal, '2026-01-10')).toBe(0))
  it('ignores a zero goal', () =>
    expect(waterStreak([water('2026-01-10', 0)], 0, '2026-01-10')).toBe(0))
})

describe('workoutMinutesByWeek', () => {
  it('is empty for no logs', () => expect(workoutMinutesByWeek([], 1)).toEqual([]))
  it('groups by week start, sorted ascending', () => {
    // 2026-01-05 is a Monday
    const out = workoutMinutesByWeek(
      [workout('2026-01-12', 10), workout('2026-01-05', 30), workout('2026-01-11', 20)],
      1,
    )
    expect(out).toEqual([
      { weekStart: '2026-01-05', minutes: 50 },
      { weekStart: '2026-01-12', minutes: 10 },
    ])
  })
  it('respects Sunday week start', () => {
    const out = workoutMinutesByWeek([workout('2026-01-11', 20), workout('2026-01-10', 5)], 0)
    expect(out).toEqual([
      { weekStart: '2026-01-04', minutes: 5 },
      { weekStart: '2026-01-11', minutes: 20 },
    ])
  })
})

describe('tagMoodImpact', () => {
  it('ignores tags with fewer than 3 occurrences', () => {
    const logs = [mood('1', 5, ['a']), mood('2', 5, ['a']), mood('3', 2), mood('4', 2)]
    expect(tagMoodImpact(logs)).toEqual([])
  })
  it('compares mean mood with and without the tag', () => {
    const logs = [
      mood('1', 5, ['outdoors']),
      mood('2', 4, ['outdoors']),
      mood('3', 5, ['outdoors']),
      mood('4', 3),
      mood('5', 3),
    ]
    const [r] = tagMoodImpact(logs)
    expect(r?.tag).toBe('outdoors')
    expect(r?.count).toBe(3)
    expect(r?.withAvg).toBeCloseTo(14 / 3)
    expect(r?.withoutAvg).toBe(3)
    expect(r?.diff).toBeCloseTo(14 / 3 - 3)
  })
  it('skips tags present on every day (nothing to compare against)', () => {
    const logs = [mood('1', 5, ['a']), mood('2', 4, ['a']), mood('3', 3, ['a'])]
    expect(tagMoodImpact(logs)).toEqual([])
  })
  it('sorts by diff descending', () => {
    const logs = [
      mood('1', 5, ['up']),
      mood('2', 5, ['up']),
      mood('3', 5, ['up']),
      mood('4', 1, ['down']),
      mood('5', 1, ['down']),
      mood('6', 1, ['down']),
      mood('7', 3),
      mood('8', 3),
    ]
    expect(tagMoodImpact(logs).map((r) => r.tag)).toEqual(['up', 'down'])
  })
})

describe('goalSummary', () => {
  it('reports under, over and on goal', () => {
    expect(goalSummary(7.5, 8)).toBe('0.5 h under your 8 h goal')
    expect(goalSummary(9, 8)).toBe('1 h over your 8 h goal')
    expect(goalSummary(8, 8)).toBe('Right on your 8 h goal')
  })
})

describe('describeImpact', () => {
  const base = { tag: 'outdoors', count: 3, withAvg: 4, withoutAvg: 3.2 }
  it('says better, lower or the same', () => {
    expect(describeImpact({ ...base, diff: 0.8 })).toBe(
      'You feel about 0.8 better on days tagged outdoors.',
    )
    expect(describeImpact({ ...base, diff: -1.2 })).toBe(
      'You feel about 1.2 lower on days tagged outdoors.',
    )
    expect(describeImpact({ ...base, diff: 0.01 })).toBe(
      'Your mood looks the same on days tagged outdoors.',
    )
  })
})
