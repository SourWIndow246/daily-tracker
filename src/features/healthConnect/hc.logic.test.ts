import { describe, expect, it } from 'vitest'
import {
  formatSyncedAt,
  localParts,
  mapSleep,
  mapSteps,
  mapWeights,
  planSleep,
  planSteps,
  planWeights,
  shouldSync,
  syncWindow,
} from './hc.logic'

const H = 3_600_000
// 2025-03-10 23:00 at +05:30 is 17:30 UTC.
const bed = Date.UTC(2025, 2, 10, 17, 30)
const IST = 19_800
const night = {
  startMs: bed,
  endMs: bed + 7 * H,
  startOffsetSec: IST,
  endOffsetSec: IST,
  awakeMs: 0,
}
const range = { startDate: '2025-03-01', endDate: '2025-03-31' }

describe('shouldSync', () => {
  it('is due when never synced or forced', () => {
    expect(shouldSync({ now: 1000, lastSyncAt: null })).toBe(true)
    expect(shouldSync({ now: 1000, lastSyncAt: 999, force: true })).toBe(true)
  })
  it('throttles to 15 minutes', () => {
    const last = 1_000_000
    expect(shouldSync({ now: last + 14 * 60_000, lastSyncAt: last })).toBe(false)
    expect(shouldSync({ now: last + 15 * 60_000, lastSyncAt: last })).toBe(true)
  })
  it('treats a clock that went backwards as due', () => {
    expect(shouldSync({ now: 10, lastSyncAt: 5000 })).toBe(true)
  })
})

describe('syncWindow', () => {
  it('imports 30 days on the first sync', () => {
    expect(syncWindow(null, '2025-03-31')).toEqual({
      startDate: '2025-03-02',
      endDate: '2025-03-31',
    })
  })
  it('is incremental with two days of overlap, never beyond 30 days', () => {
    const last = new Date(2025, 2, 29, 12).getTime()
    expect(syncWindow(last, '2025-03-31')).toEqual({
      startDate: '2025-03-27',
      endDate: '2025-03-31',
    })
    const old = new Date(2024, 0, 1).getTime()
    expect(syncWindow(old, '2025-03-31').startDate).toBe('2025-03-02')
  })
  it('full ignores the last sync', () => {
    const last = new Date(2025, 2, 30).getTime()
    expect(syncWindow(last, '2025-03-31', true).startDate).toBe('2025-03-02')
  })
})

describe('mapping', () => {
  it('localParts uses the recorded offset', () => {
    expect(localParts(bed, IST)).toEqual({ date: '2025-03-10', time: '23:00' })
  })
  it('steps: skips empty days, rounds, marks the source', () => {
    expect(
      mapSteps([
        { date: '2025-03-01', steps: 0 },
        { date: '2025-03-02', steps: 5000.4 },
        { date: '2025-03-03', steps: 9e9 },
      ]),
    ).toEqual([{ date: '2025-03-02', steps: 5000, source: 'health-connect' }])
  })
  it('sleep: dates the night by wake-up day, quality 3, hours excluding awake time', () => {
    const [n] = mapSleep([{ ...night, awakeMs: H }], range)
    expect(n).toEqual({
      date: '2025-03-11',
      bedTime: '23:00',
      wakeTime: '06:00',
      hours: 6,
      quality: 3,
      source: 'health-connect',
    })
  })
  it('sleep: longest session ending that day wins; naps and out-of-range are dropped', () => {
    const nap = { ...night, startMs: night.endMs + 4 * H, endMs: night.endMs + 5 * H }
    const tiny = { ...night, startMs: night.endMs + 6 * H, endMs: night.endMs + 6.2 * H }
    const out = mapSleep([nap, night, tiny], range)
    expect(out).toHaveLength(1)
    expect(out[0]?.bedTime).toBe('23:00')
    expect(mapSleep([night], { startDate: '2025-03-12', endDate: '2025-03-20' })).toEqual([])
  })
  it('weight: rounds to 0.01 and drops repeats and nonsense', () => {
    const r = { timeMs: bed, offsetSec: IST, kg: 70.456 }
    expect(mapWeights([r, { ...r }, { ...r, kg: 0 }])).toEqual([
      { date: '2025-03-10', time: '23:00', weightKg: 70.46, source: 'health-connect' },
    ])
  })
})

describe('never overwrite manual, dedupe', () => {
  const step = { date: '2025-03-02', steps: 6000, source: 'health-connect' as const }
  it('steps', () => {
    expect(planSteps([step], new Map())).toEqual([step])
    expect(
      planSteps([step], new Map([[step.date, { steps: 100, source: 'manual' as const }]])),
    ).toEqual([])
    expect(planSteps([step], new Map([[step.date, { steps: 100 }]]))).toEqual([])
    const same = { steps: 6000, source: 'health-connect' as const }
    expect(planSteps([step], new Map([[step.date, same]]))).toEqual([])
    const changed = { steps: 100, source: 'health-connect' as const }
    expect(planSteps([step], new Map([[step.date, changed]]))).toEqual([step])
  })
  it('sleep', () => {
    const [d] = mapSleep([night], range)
    if (!d) throw new Error('no draft')
    const row = { bedTime: d.bedTime, wakeTime: d.wakeTime, hours: d.hours }
    const hcRow = { ...row, source: 'health-connect' as const }
    expect(planSleep([d], new Map([[d.date, { ...row, source: 'manual' as const }]]))).toEqual([])
    expect(planSleep([d], new Map([[d.date, row]]))).toEqual([])
    expect(planSleep([d], new Map([[d.date, hcRow]]))).toEqual([])
    expect(planSleep([d], new Map([[d.date, { ...hcRow, hours: 5 }]]))).toEqual([d])
  })
  it('weight: same date, time and value is skipped, anything else is added', () => {
    const w = { date: '2025-03-10', time: '07:00', weightKg: 70, source: 'health-connect' as const }
    expect(planWeights([w, { ...w }], [])).toEqual([w])
    expect(planWeights([w], [{ date: w.date, time: '07:00', weightKg: 70.001 }])).toEqual([])
    expect(planWeights([w], [{ date: w.date, time: '07:01', weightKg: 70 }])).toEqual([w])
    expect(planWeights([w], [{ date: w.date, time: '07:00', weightKg: 71 }])).toEqual([w])
  })
})

describe('formatSyncedAt', () => {
  const now = new Date(2025, 2, 10, 12).getTime()
  it('reads naturally', () => {
    expect(formatSyncedAt(now, null)).toBe('Not synced yet')
    expect(formatSyncedAt(now, now - 20_000)).toBe('Just now')
    expect(formatSyncedAt(now, now - 5 * 60_000)).toBe('5 min ago')
    expect(formatSyncedAt(now, now - 3 * H)).toBe('3 h ago')
    expect(formatSyncedAt(now, new Date(2025, 2, 9, 9).getTime())).toBe('Yesterday')
  })
})
