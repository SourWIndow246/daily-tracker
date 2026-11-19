import { describe, expect, it } from 'vitest'
import type {
  BaseRow,
  Expense,
  Habit,
  HabitLog,
  MoodLog,
  SleepLog,
  WaterLog,
  Workout,
} from '@/core/types'
import {
  bestWeekday,
  clampRange,
  dailyParts,
  dailyScore,
  emptyData,
  periodStats,
  previousRange,
  rangeFor,
  scoreMap,
  weeklyReview,
  type InsightData,
} from './insights.logic'

const settings = { sleepGoalHours: 8, waterGoal: 8 }

const base = (over: Partial<BaseRow> = {}): BaseRow => ({
  id: Math.random().toString(36).slice(2),
  userId: null,
  createdAt: new Date(2025, 0, 1).getTime(),
  updatedAt: 0,
  deletedAt: null,
  dirty: 0,
  ...over,
})
const mood = (date: string, m: 1 | 2 | 3 | 4 | 5): MoodLog => ({
  ...base(),
  date,
  mood: m,
  energy: 3,
  tags: [],
})
const sleep = (date: string, hours: number): SleepLog => ({
  ...base(),
  date,
  bedTime: '23:00',
  wakeTime: '07:00',
  hours,
  quality: 3,
})
const water = (date: string, glasses: number): WaterLog => ({ ...base(), date, glasses })
const workout = (date: string): Workout => ({
  ...base(),
  date,
  type: 'run',
  minutes: 30,
  intensity: 2,
})
const expense = (date: string, amount: number): Expense => ({
  ...base(),
  date,
  amount,
  category: 'food',
})
const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  ...base({ id }),
  name: id,
  icon: 'Check',
  color: 'teal',
  schedule: { kind: 'daily' },
  archived: false,
  order: 0,
  ...over,
})
const log = (habitId: string, date: string, done = true): HabitLog => ({
  ...base(),
  habitId,
  date,
  done,
})
const data = (over: Partial<InsightData> = {}): InsightData => ({ ...emptyData(), ...over })

describe('dailyScore', () => {
  it('is null when the day has no data', () => {
    expect(dailyScore('2026-03-04', data(), settings)).toBeNull()
  })
  it('uses mood / 5 for a mood-only day', () => {
    expect(
      dailyScore('2026-03-04', data({ moodLogs: [mood('2026-03-04', 4)] }), settings),
    ).toBeCloseTo(0.8)
  })
  it('averages only the parts that exist', () => {
    const d = data({ moodLogs: [mood('2026-03-04', 5)], sleepLogs: [sleep('2026-03-04', 4)] })
    expect(dailyScore('2026-03-04', d, settings)).toBeCloseTo(0.75)
  })
  it('caps sleep and water at 1', () => {
    const d = data({ sleepLogs: [sleep('2026-03-04', 10)], waterLogs: [water('2026-03-04', 12)] })
    expect(dailyScore('2026-03-04', d, settings)).toBe(1)
  })
  it('counts the share of daily habits done', () => {
    const d = data({
      habits: [habit('a'), habit('b')],
      habitLogs: [log('a', '2026-03-04'), log('b', '2026-03-04', false)],
    })
    expect(dailyParts('2026-03-04', d, settings).habits).toBeCloseTo(0.5)
  })
  it('ignores archived, weekly and not-yet-created habits', () => {
    const d = data({
      habits: [
        habit('a'),
        habit('arch', { archived: true }),
        habit('wk', { schedule: { kind: 'weekly', timesPerWeek: 3 } }),
        habit('late', { createdAt: new Date(2026, 5, 1).getTime() }),
      ],
      habitLogs: [log('a', '2026-03-04')],
    })
    expect(dailyParts('2026-03-04', d, settings).habits).toBe(1)
  })
  it('ignores soft-deleted rows', () => {
    const m = { ...mood('2026-03-04', 5), deletedAt: 1 }
    expect(dailyScore('2026-03-04', data({ moodLogs: [m] }), settings)).toBeNull()
  })
})

describe('scoreMap', () => {
  it('maps only days that have a score', () => {
    const d = data({ moodLogs: [mood('2026-03-02', 5), mood('2026-03-04', 1)] })
    expect(scoreMap({ from: '2026-03-01', to: '2026-03-05' }, d, settings)).toEqual({
      '2026-03-02': 1,
      '2026-03-04': 0.2,
    })
  })
})

describe('periodStats', () => {
  const range = { from: '2026-03-01', to: '2026-03-07' }
  it('returns nulls and zeros for empty data', () => {
    expect(periodStats(range, data(), settings)).toEqual({
      avgMood: null,
      avgSleep: null,
      habitCompletion: null,
      workouts: 0,
      spend: 0,
    })
  })
  it('summarises the range, boundaries inclusive', () => {
    const d = data({
      moodLogs: [mood('2026-03-01', 4), mood('2026-03-07', 2), mood('2026-03-08', 5)],
      sleepLogs: [sleep('2026-02-28', 3), sleep('2026-03-03', 7), sleep('2026-03-04', 6)],
      workouts: [workout('2026-03-01'), workout('2026-03-07'), workout('2026-03-09')],
      expenses: [expense('2026-03-02', 1000), expense('2026-03-07', 500), expense('2026-03-08', 9)],
    })
    const s = periodStats(range, d, settings)
    expect(s.avgMood).toBe(3)
    expect(s.avgSleep).toBe(6.5)
    expect(s.workouts).toBe(2)
    expect(s.spend).toBe(1500)
  })
  it('averages daily habit completion over days that have habits', () => {
    const d = data({
      habits: [habit('a')],
      habitLogs: [log('a', '2026-03-01'), log('a', '2026-03-02')],
    })
    expect(periodStats({ from: '2026-03-01', to: '2026-03-04' }, d, settings).habitCompletion).toBe(
      0.5,
    )
  })
  it('works across a year boundary', () => {
    const d = data({ workouts: [workout('2025-12-31'), workout('2026-01-01')] })
    expect(periodStats({ from: '2025-12-30', to: '2026-01-02' }, d, settings).workouts).toBe(2)
  })
})

describe('previousRange', () => {
  it('returns the equal-length range immediately before', () => {
    expect(previousRange({ from: '2026-03-02', to: '2026-03-08' })).toEqual({
      from: '2026-02-23',
      to: '2026-03-01',
    })
  })
  it('crosses year ends', () => {
    expect(previousRange({ from: '2026-01-01', to: '2026-01-31' })).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    })
  })
  it('handles a single day', () => {
    expect(previousRange({ from: '2026-03-01', to: '2026-03-01' })).toEqual({
      from: '2026-02-28',
      to: '2026-02-28',
    })
  })
})

describe('rangeFor and clampRange', () => {
  it('this week respects weekStartsOn', () => {
    expect(rangeFor('thisWeek', '2026-03-04', 1)).toEqual({ from: '2026-03-02', to: '2026-03-08' })
    expect(rangeFor('thisWeek', '2026-03-04', 0)).toEqual({ from: '2026-03-01', to: '2026-03-07' })
  })
  it('last week is the full week before', () => {
    expect(rangeFor('lastWeek', '2026-03-04', 1)).toEqual({ from: '2026-02-23', to: '2026-03-01' })
  })
  it('this month is the calendar month', () => {
    expect(rangeFor('thisMonth', '2026-02-10', 1)).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  })
  it('last 3 months starts at the first of the month two months back', () => {
    expect(rangeFor('last3Months', '2026-02-10', 1)).toEqual({
      from: '2025-12-01',
      to: '2026-02-10',
    })
  })
  it('this year runs from 1 January to today', () => {
    expect(rangeFor('thisYear', '2026-02-10', 1)).toEqual({ from: '2026-01-01', to: '2026-02-10' })
  })
  it('clamps future days off a range', () => {
    expect(clampRange({ from: '2026-03-02', to: '2026-03-08' }, '2026-03-04')).toEqual({
      from: '2026-03-02',
      to: '2026-03-04',
    })
    expect(clampRange({ from: '2026-02-23', to: '2026-03-01' }, '2026-03-04').to).toBe('2026-03-01')
  })
})

describe('bestWeekday', () => {
  it('is null with no scores', () => {
    expect(bestWeekday({})).toBeNull()
  })
  it('finds the weekday with the highest average', () => {
    // 2026-03-02 is a Monday, 2026-03-03 a Tuesday
    const r = bestWeekday({ '2026-03-02': 0.4, '2026-03-09': 0.6, '2026-03-03': 0.9 })
    expect(r?.weekday).toBe(2)
    expect(r?.average).toBeCloseTo(0.9)
    expect(r?.averages[1]).toBeCloseTo(0.5)
    expect(r?.averages[0]).toBeNull()
  })
})

describe('weeklyReview', () => {
  const none = { avgMood: null, avgSleep: null, habitCompletion: null, workouts: 0, spend: 0 }
  it('invites logging when nothing exists', () => {
    const r = weeklyReview(none, settings)
    expect(r).toHaveLength(1)
    expect(r[0]).toMatch(/nothing logged/i)
  })
  it('compares sleep with the goal', () => {
    const r = weeklyReview({ ...none, avgSleep: 6.4 }, settings)
    expect(r).toContain('You slept 6.4 h on average, 1.6 h under your goal.')
    expect(weeklyReview({ ...none, avgSleep: 8.5 }, settings)[0]).toContain('0.5 h over your goal')
  })
  it('reports mood, habits, workouts and spend, at most five lines', () => {
    const r = weeklyReview(
      { avgMood: 3.84, avgSleep: 7, habitCompletion: 0.725, workouts: 1, spend: 125000 },
      settings,
    )
    expect(r).toHaveLength(5)
    expect(r.join(' ')).toContain('3.8 out of 5')
    expect(r.join(' ')).toContain('73%')
    expect(r.join(' ')).toContain('1 workout.')
    expect(r.join(' ')).toContain('₹1,250.00')
  })
})
