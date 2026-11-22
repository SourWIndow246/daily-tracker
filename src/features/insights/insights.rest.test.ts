import { describe, expect, it } from 'vitest'
import type { BaseRow, Habit, HabitLog } from '@/core/types'
import type { PauseSpan } from '@/features/habits/habits.rest'
import { dailyParts, emptyData, periodStats, type InsightData } from './insights.logic'
import { topStreaks } from './streaks'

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
const habit = (id: string, over: Partial<Habit> & { restDays?: number[] } = {}): Habit =>
  ({
    ...base({ id }),
    name: id,
    icon: 'Check',
    color: 'teal',
    schedule: { kind: 'daily' },
    archived: false,
    order: 0,
    ...over,
  }) as Habit
const log = (habitId: string, date: string, over: Partial<HabitLog> & { skipped?: boolean } = {}) =>
  ({ ...base(), habitId, date, done: true, ...over }) as HabitLog
const rest = (habitId: string, date: string) => log(habitId, date, { done: false, skipped: true })
const data = (over: Partial<InsightData> = {}): InsightData => ({ ...emptyData(), ...over })
const pause = (from: string, until: string | null): PauseSpan => ({ from, until })

// 2026-03-01 Sunday, 02 Monday, 04 Wednesday.
const SUN = '2026-03-01'
const MON = '2026-03-02'
const TODAY = '2026-03-04'

describe('day habit completion with neutral days', () => {
  it('leaves a habit out on its rest weekday', () => {
    const d = data({
      habits: [habit('a', { restDays: [0] }), habit('b')],
      habitLogs: [log('b', SUN)],
    })
    // a rests on Sunday, so only b is due and b is done.
    expect(dailyParts(SUN, d, settings).habits).toBe(1)
    expect(dailyParts(MON, d, settings).habits).toBe(0)
  })
  it('a habit done on its rest day still counts, as due and done', () => {
    const d = data({
      habits: [habit('a', { restDays: [0] }), habit('b')],
      habitLogs: [log('a', SUN)],
    })
    expect(dailyParts(SUN, d, settings).habits).toBeCloseTo(0.5)
  })
  it('a one-off rest day is not due for that habit only', () => {
    const d = data({
      habits: [habit('a'), habit('b')],
      habitLogs: [rest('a', MON), log('b', MON)],
    })
    expect(dailyParts(MON, d, settings).habits).toBe(1)
  })
  it('a pause removes the habits part for the day, unless something was done', () => {
    const paused = data({ habits: [habit('a')], pauses: [pause(MON, TODAY)] })
    expect(dailyParts(MON, paused, settings).habits).toBeUndefined()
    const doneAnyway = data({
      habits: [habit('a'), habit('b')],
      habitLogs: [log('a', MON)],
      pauses: [pause(MON, TODAY)],
    })
    expect(dailyParts(MON, doneAnyway, settings).habits).toBe(1)
  })
  it('an open pause covers later days, a deleted pause nothing', () => {
    const open = data({ habits: [habit('a')], pauses: [pause(MON, null)] })
    expect(dailyParts('2026-04-01', open, settings).habits).toBeUndefined()
    expect(dailyParts(SUN, open, settings).habits).toBe(0)
    const gone = data({
      habits: [habit('a')],
      pauses: [{ from: MON, until: null, deletedAt: 3 }],
    })
    expect(dailyParts(TODAY, gone, settings).habits).toBe(0)
  })
  it('period completion skips neutral days instead of counting them as misses', () => {
    const d = data({
      habits: [habit('a', { restDays: [0] })],
      habitLogs: [log('a', MON), log('a', '2026-03-03')],
      pauses: [pause('2026-03-05', '2026-03-06')],
    })
    // Sun 01 rest, Mon + Tue done, Wed 04 missed, Thu/Fri paused.
    const stats = periodStats({ from: SUN, to: '2026-03-06' }, d, settings)
    expect(stats.habitCompletion).toBeCloseTo(2 / 3)
  })
})

describe('topStreaks with neutral days', () => {
  it('uses rest weekdays, rest logs and pauses', () => {
    const h = habit('a', { restDays: [0] })
    const logs = [log('a', '2026-02-27'), log('a', '2026-02-28'), log('a', '2026-03-03')]
    const plain = topStreaks([h], logs, TODAY, 1)
    expect(plain[0]?.streak).toBe(1)
    const withRest = topStreaks([h], [...logs, rest('a', MON)], TODAY, 1)
    expect(withRest[0]?.streak).toBe(3) // Fri, Sat, (Sun rest), (Mon rest), Tue
  })
  it('a pause bridges a gap in the leaderboard', () => {
    const h = habit('a')
    const logs = [log('a', SUN), log('a', '2026-03-03')]
    expect(topStreaks([h], logs, '2026-03-03', 1)[0]?.streak).toBe(1)
    const bridged = topStreaks([h], logs, '2026-03-03', 1, 5, [pause(MON, MON)])
    expect(bridged[0]?.streak).toBe(2)
  })
  it('weekly streaks scale for paused days', () => {
    const w = habit('w', { schedule: { kind: 'weekly', timesPerWeek: 3 } })
    // Week of Feb 23: Mon-Thu paused (target 2), two done; week of Feb 16 has 3 done.
    const logs = ['2026-02-16', '2026-02-17', '2026-02-18', '2026-02-27', '2026-02-28'].map((d) =>
      log('w', d),
    )
    expect(topStreaks([w], logs, '2026-03-01', 1)[0]?.streak).toBe(1)
    const scaled = topStreaks([w], logs, '2026-03-01', 1, 5, [pause('2026-02-23', '2026-02-26')])
    expect(scaled[0]).toMatchObject({ streak: 2, unit: 'week' })
  })
})
