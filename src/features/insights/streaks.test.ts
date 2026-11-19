import { describe, expect, it } from 'vitest'
import type { BaseRow, Habit, HabitLog } from '@/core/types'
import { topStreaks } from './streaks'

const base = (over: Partial<BaseRow> = {}): BaseRow => ({
  id: Math.random().toString(36).slice(2),
  userId: null,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  dirty: 0,
  ...over,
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

const TODAY = '2026-03-04' // Wednesday

describe('topStreaks', () => {
  it('counts consecutive daily completions ending today', () => {
    const r = topStreaks(
      [habit('a')],
      [log('a', TODAY), log('a', '2026-03-03'), log('a', '2026-03-02')],
      TODAY,
      1,
    )
    expect(r).toEqual([{ habit: expect.objectContaining({ id: 'a' }), streak: 3, unit: 'day' }])
  })
  it('keeps a streak alive when today is not done yet', () => {
    const r = topStreaks([habit('a')], [log('a', '2026-03-03'), log('a', '2026-03-02')], TODAY, 1)
    expect(r[0]?.streak).toBe(2)
  })
  it('breaks on a missed day and ignores done:false logs', () => {
    const r = topStreaks(
      [habit('a')],
      [log('a', TODAY), log('a', '2026-03-03', false), log('a', '2026-03-02')],
      TODAY,
      1,
    )
    expect(r[0]?.streak).toBe(1)
  })
  it('drops habits with no current streak and archived habits', () => {
    const r = topStreaks(
      [habit('a'), habit('b', { archived: true })],
      [log('a', '2026-02-20'), log('b', TODAY)],
      TODAY,
      1,
    )
    expect(r).toEqual([])
  })
  it('counts weeks that met the weekly target, current week optional', () => {
    const h = habit('w', { schedule: { kind: 'weekly', timesPerWeek: 2 } })
    const logs = [
      log('w', '2026-02-23'), // week of Feb 23
      log('w', '2026-02-24'),
      log('w', '2026-03-02'), // current week: only 1 so far
      log('w', '2026-03-03'),
    ]
    expect(topStreaks([h], logs, TODAY, 1)[0]).toEqual({ habit: h, streak: 2, unit: 'week' })
    const short = topStreaks(
      [h],
      [log('w', '2026-02-23'), log('w', '2026-02-24'), log('w', '2026-03-02')],
      TODAY,
      1,
    )
    expect(short[0]?.streak).toBe(1)
  })
  it('sorts by streak length and returns at most the limit', () => {
    const hs = ['a', 'b', 'c'].map((id) => habit(id))
    const logs = [
      log('a', TODAY),
      log('b', TODAY),
      log('b', '2026-03-03'),
      log('c', TODAY),
      log('c', '2026-03-03'),
      log('c', '2026-03-02'),
    ]
    const r = topStreaks(hs, logs, TODAY, 1, 2)
    expect(r.map((x) => x.habit.id)).toEqual(['c', 'b'])
  })
  it('crosses month and year ends', () => {
    const r = topStreaks(
      [habit('a')],
      [log('a', '2026-01-01'), log('a', '2025-12-31')],
      '2026-01-01',
      1,
    )
    expect(r[0]?.streak).toBe(2)
  })
})
