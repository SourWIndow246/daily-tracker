import { describe, expect, it } from 'vitest'
import type { WeightLog } from '@/core/types'
import {
  canEditWeight,
  changeOver,
  dailyWeights,
  daysBetween,
  inRange,
  movingAverage,
  newestFirst,
} from './weight.logic'

let n = 0
const w = (date: string, kg: number, over: Partial<WeightLog> = {}): WeightLog => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  userId: null,
  createdAt: n,
  updatedAt: n,
  deletedAt: null,
  dirty: 0,
  date,
  weightKg: kg,
  ...over,
})

describe('dailyWeights', () => {
  it('takes the latest entry of each day, by time then creation order', () => {
    const rows = [
      w('2024-03-05', 72.0, { time: '07:00' }),
      w('2024-03-05', 73.0, { time: '21:00' }),
      w('2024-03-05', 72.5, { time: '12:00' }),
      w('2024-03-06', 71.0),
      w('2024-03-06', 71.5), // no times: the one made later wins
    ]
    const d = dailyWeights(rows)
    expect(d.map((x) => [x.date, x.kg])).toEqual([
      ['2024-03-05', 73.0],
      ['2024-03-06', 71.5],
    ])
  })
  it('ignores soft-deleted rows, so deleting the latest reveals the previous one', () => {
    const rows = [
      w('2024-03-05', 72.0, { time: '07:00' }),
      w('2024-03-05', 73.0, { time: '21:00', deletedAt: 9 }),
    ]
    expect(dailyWeights(rows)[0]?.kg).toBe(72.0)
    expect(dailyWeights([w('2024-03-05', 72, { deletedAt: 1 })])).toEqual([])
  })
  it('returns days in ascending order whatever the input order', () => {
    const d = dailyWeights([w('2024-03-07', 70), w('2024-03-05', 72), w('2024-03-06', 71)])
    expect(d.map((x) => x.date)).toEqual(['2024-03-05', '2024-03-06', '2024-03-07'])
  })
})

describe('newestFirst', () => {
  it('orders by date, then time, then creation, newest first, without deleted rows', () => {
    const a = w('2024-03-05', 72, { time: '07:00' })
    const b = w('2024-03-05', 73, { time: '21:00' })
    const c = w('2024-03-06', 71)
    const gone = w('2024-03-07', 70, { deletedAt: 1 })
    expect(newestFirst([a, gone, b, c])).toEqual([c, b, a])
  })
})

describe('daysBetween', () => {
  it('counts calendar days across month ends and DST', () => {
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2)
    expect(daysBetween('2024-03-09', '2024-03-11')).toBe(2)
    expect(daysBetween('2024-10-26', '2024-10-28')).toBe(2)
    expect(daysBetween('2024-03-05', '2024-03-05')).toBe(0)
    expect(daysBetween('2024-03-05', '2024-03-01')).toBe(-4)
  })
})

describe('movingAverage', () => {
  it('averages the days inside the trailing 7-day window', () => {
    const days = [
      { date: '2024-03-01', kg: 70 },
      { date: '2024-03-02', kg: 72 },
      { date: '2024-03-03', kg: 74 },
    ]
    expect(movingAverage(days).map((p) => p.avg)).toEqual([70, 71, 72])
  })
  it('drops days that fall out of the window (7 days means today and the 6 before)', () => {
    const days = [
      { date: '2024-03-01', kg: 100 },
      { date: '2024-03-07', kg: 70 }, // day 1 is still inside (6 days earlier)
      { date: '2024-03-08', kg: 72 }, // day 1 has now left the window
    ]
    const avg = movingAverage(days).map((p) => p.avg)
    expect(avg[1]).toBe(85)
    expect(avg[2]).toBe(71)
  })
  it('gaps do not pull the average down: only logged days count', () => {
    const days = [
      { date: '2024-03-01', kg: 70 },
      { date: '2024-03-20', kg: 80 },
    ]
    expect(movingAverage(days).map((p) => p.avg)).toEqual([70, 80])
  })
  it('handles empty and single inputs and a custom window', () => {
    expect(movingAverage([])).toEqual([])
    expect(movingAverage([{ date: '2024-03-01', kg: 70 }])[0]?.avg).toBe(70)
    const three = movingAverage(
      [
        { date: '2024-03-01', kg: 60 },
        { date: '2024-03-02', kg: 70 },
        { date: '2024-03-03', kg: 80 },
      ],
      2,
    )
    expect(three.map((p) => p.avg)).toEqual([60, 65, 75])
  })
  it('is fast on a decade of daily data', () => {
    const days = Array.from({ length: 3650 }, (_, i) => ({
      date: new Date(Date.UTC(2015, 0, 1 + i)).toISOString().slice(0, 10),
      kg: 70 + (i % 7),
    }))
    const start = performance.now()
    expect(movingAverage(days)).toHaveLength(3650)
    expect(performance.now() - start).toBeLessThan(500)
  })
})

describe('inRange', () => {
  const days = [
    { date: '2024-01-01' },
    { date: '2024-02-10' },
    { date: '2024-03-05' },
    { date: '2024-03-31' },
  ]
  it('30 days is today and the 29 before; all keeps everything', () => {
    expect(inRange(days, '30d', '2024-03-31').map((d) => d.date)).toEqual([
      '2024-03-05',
      '2024-03-31',
    ])
    expect(inRange(days, '90d', '2024-03-31')).toHaveLength(3)
    expect(inRange(days, '1y', '2024-03-31')).toHaveLength(4)
    expect(inRange(days, 'all', '2024-03-31')).toHaveLength(4)
  })
  it('never includes days after today', () => {
    expect(inRange(days, '30d', '2024-03-10').map((d) => d.date)).toEqual([
      '2024-02-10',
      '2024-03-05',
    ])
  })
})

describe('changeOver', () => {
  const daily = dailyWeights([w('2024-03-01', 74), w('2024-03-05', 73), w('2024-03-12', 72)])
  it('compares the latest day with the latest day on or before a week earlier', () => {
    const c = changeOver(daily, '2024-03-12')
    expect(c?.current.kg).toBe(72)
    expect(c?.previous.date).toBe('2024-03-05')
    expect(c?.deltaKg).toBe(-1)
  })
  it('uses the latest entry up to the chosen day, not later ones', () => {
    const c = changeOver(daily, '2024-03-08')
    expect(c?.current.date).toBe('2024-03-05')
    expect(c?.previous.date).toBe('2024-03-01')
  })
  it('is null when there is no week-old entry close enough, or only one entry', () => {
    expect(changeOver(dailyWeights([w('2024-03-12', 72)]), '2024-03-12')).toBeNull()
    // The only older entry is 40 days before the 7-day mark: too stale to call "a week ago".
    expect(
      changeOver(dailyWeights([w('2024-01-01', 75), w('2024-03-12', 72)]), '2024-03-12'),
    ).toBeNull()
    expect(changeOver([], '2024-03-12')).toBeNull()
    expect(changeOver(daily, '2024-02-01')).toBeNull()
  })
})

describe('canEditWeight', () => {
  const today = '2024-03-10'
  it('allows today and the two days before', () => {
    expect(canEditWeight('2024-03-10', today)).toBe(true)
    expect(canEditWeight('2024-03-09', today)).toBe(true)
    expect(canEditWeight('2024-03-08', today)).toBe(true)
  })
  it('refuses anything older or in the future', () => {
    expect(canEditWeight('2024-03-07', today)).toBe(false)
    expect(canEditWeight('2023-03-10', today)).toBe(false)
    expect(canEditWeight('2024-03-11', today)).toBe(false)
  })
  it('crosses month and year boundaries', () => {
    expect(canEditWeight('2023-12-30', '2024-01-01')).toBe(true)
    expect(canEditWeight('2023-12-29', '2024-01-01')).toBe(false)
    expect(canEditWeight('2024-02-29', '2024-03-02')).toBe(true)
  })
})
