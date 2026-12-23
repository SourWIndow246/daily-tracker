import Dexie from 'dexie'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TrackerDB, db } from '@/core/db'
import { create, remove, restore, update } from '@/core/repo'
import { syncBus } from '@/core/syncBus'
import { toKey } from '@/core/dates'
import { addWeight, changeWeight, countDuplicates, importWeights } from './weight.data'
import type { ImportRow } from './weight.import'
import { parseWeightFile } from './weight.import'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  vi.restoreAllMocks()
})

const row = (date: string, weightKg: number, line = 1, time?: string): ImportRow => ({
  date,
  weightKg,
  line,
  ...(time ? { time } : {}),
})

describe('weightLogs repo', () => {
  it('creates a manual entry with sync bookkeeping and no empty optional fields', async () => {
    const r = await addWeight({ date: '2026-03-04', weightKg: 72.4, note: '  ' })
    expect(r).toMatchObject({ date: '2026-03-04', weightKg: 72.4, source: 'manual', dirty: 1 })
    expect(r).not.toHaveProperty('note')
    expect(r).not.toHaveProperty('time')
    expect(await db.weightLogs.count()).toBe(1)
  })

  it('allows several entries on one day (no one-row-per-day rule)', async () => {
    await addWeight({ date: '2026-03-04', weightKg: 72.4, time: '07:00' })
    await addWeight({ date: '2026-03-04', weightKg: 72.9, time: '21:00' })
    expect(await db.weightLogs.where('date').equals('2026-03-04').count()).toBe(2)
  })

  it('rejects impossible weights and bad dates before writing', async () => {
    await expect(addWeight({ date: '2026-03-04', weightKg: 0 })).rejects.toThrow()
    await expect(addWeight({ date: '2026-3-4', weightKg: 70 })).rejects.toThrow()
    await expect(addWeight({ date: '2026-03-04', weightKg: 70, time: '7:00' })).rejects.toThrow()
    expect(await db.weightLogs.count()).toBe(0)
  })

  it('keeps a changed Health Connect reading as your own, so the phone does not add it again', async () => {
    const r = await create('weightLogs', {
      date: '2026-03-04',
      time: '07:10',
      weightKg: 83.4,
      source: 'health-connect',
    })
    await changeWeight(r, { date: r.date, time: r.time, weightKg: 83.4, note: 'After a run' })
    expect(await db.weightLogs.get(r.id)).toMatchObject({
      source: 'health-connect',
      deletedAt: null,
    })
    await changeWeight(r, { date: r.date, time: r.time, weightKg: 73.4 })
    expect((await db.weightLogs.get(r.id))?.deletedAt).not.toBeNull()
    const live = (await db.weightLogs.toArray()).filter((w) => w.deletedAt === null)
    expect(live).toHaveLength(1)
    expect(live[0]).toMatchObject({ weightKg: 73.4, time: '07:10', source: 'manual' })
  })

  it('changes your own weigh-in in place', async () => {
    const r = await addWeight({ date: '2026-03-04', weightKg: 72.4 })
    await changeWeight(r, { date: '2026-03-03', weightKg: 72 })
    expect(await db.weightLogs.count()).toBe(1)
    expect(await db.weightLogs.get(r.id)).toMatchObject({ date: '2026-03-03', weightKg: 72 })
  })

  it('edits, soft-deletes and restores the same row (the Undo path)', async () => {
    const r = await addWeight({ date: '2026-03-04', weightKg: 72.4 })
    await update('weightLogs', r.id, { weightKg: 71.9, note: 'after run' })
    expect(await db.weightLogs.get(r.id)).toMatchObject({ weightKg: 71.9, note: 'after run' })
    await update('weightLogs', r.id, { note: undefined })
    expect(await db.weightLogs.get(r.id)).not.toHaveProperty('note')
    await remove('weightLogs', r.id)
    expect((await db.weightLogs.get(r.id))?.deletedAt).not.toBeNull()
    await restore('weightLogs', r.id)
    expect((await db.weightLogs.get(r.id))?.deletedAt).toBeNull()
    expect(await db.weightLogs.count()).toBe(1)
  })

  it('notifies the sync bus when a weight is added', async () => {
    const spy = vi.spyOn(syncBus, 'notify')
    await create('weightLogs', { date: '2026-03-04', weightKg: 72.4 })
    expect(spy).toHaveBeenCalled()
  })
})

describe('importWeights', () => {
  it('stores rows marked as imports and queued for sync', async () => {
    const res = await importWeights([
      row('2026-03-01', 72.4, 2, '07:30'),
      row('2026-03-02', 72.1, 3),
    ])
    expect(res).toEqual({ added: 2, duplicates: 0 })
    const rows = await db.weightLogs.orderBy('date').toArray()
    expect(rows.map((r) => [r.date, r.time, r.weightKg, r.source, r.dirty])).toEqual([
      ['2026-03-01', '07:30', 72.4, 'import', 1],
      ['2026-03-02', undefined, 72.1, 'import', 1],
    ])
  })

  it('skips rows whose day and weight (to 0.1 kg) are already stored, and repeats in the file', async () => {
    await addWeight({ date: '2026-03-01', weightKg: 72.4 })
    const res = await importWeights([
      row('2026-03-01', 72.42, 1), // same day, same 0.1 kg: duplicate
      row('2026-03-01', 73.4, 2), // same day, different weight: kept
      row('2026-03-02', 72.0, 3),
      row('2026-03-02', 72.0, 4), // repeated in the file
    ])
    expect(res).toEqual({ added: 2, duplicates: 2 })
    expect(await db.weightLogs.count()).toBe(3)
  })

  it('importing the same file twice adds nothing the second time', async () => {
    const rows = [row('2026-03-01', 72.4), row('2026-03-02', 72.1)]
    await importWeights(rows)
    expect(await countDuplicates(rows)).toBe(2)
    expect(await importWeights(rows)).toEqual({ added: 0, duplicates: 2 })
    expect(await db.weightLogs.count()).toBe(2)
  })

  it('does not count deleted entries as duplicates', async () => {
    const r = await addWeight({ date: '2026-03-01', weightKg: 72.4 })
    await remove('weightLogs', r.id)
    expect(await importWeights([row('2026-03-01', 72.4)])).toEqual({ added: 1, duplicates: 0 })
  })

  it('is all or nothing: one invalid row writes nothing', async () => {
    await expect(importWeights([row('2026-03-01', 72.4), row('2026-03-02', 0.5)])).rejects.toThrow()
    expect(await db.weightLogs.count()).toBe(0)
  })

  it('writes in a single transaction (a failure part-way rolls everything back)', async () => {
    const spy = vi.spyOn(db.weightLogs, 'bulkAdd').mockRejectedValueOnce(new Error('disk full'))
    await expect(importWeights([row('2026-03-01', 72.4)])).rejects.toThrow('disk full')
    spy.mockRestore()
    expect(await db.weightLogs.count()).toBe(0)
  })

  it('imports 10,000 rows from a parsed file without blocking for long', async () => {
    const lines = ['Date,Weight (kg)']
    for (let i = 0; i < 10_000; i++) {
      lines.push(`${toKey(new Date(1990, 0, 1 + i))},${(60 + (i % 400) / 10).toFixed(1)}`)
    }
    const parsed = parseWeightFile(lines.join('\n'), { today: '2100-01-01' })
    if (!parsed.ok) throw new Error('parse failed')
    expect(parsed.rows).toHaveLength(10_000)
    const start = performance.now()
    const res = await importWeights(parsed.rows)
    const ms = performance.now() - start
    expect(res.added).toBe(10_000)
    expect(await db.weightLogs.count()).toBe(10_000)
    expect(ms).toBeLessThan(8000)
  }, 20_000)

  it('does nothing for an empty list', async () => {
    expect(await importWeights([])).toEqual({ added: 0, duplicates: 0 })
  })
})

describe('database upgrade', () => {
  it('opening an older (v1) database adds weightLogs and keeps every existing row', async () => {
    db.close()
    await Dexie.delete('daily-tracker')

    const base = 'id, updatedAt, dirty, deletedAt'
    const old = new Dexie('daily-tracker')
    old.version(1).stores({
      habits: base,
      habitLogs: `${base}, date, [habitId+date]`,
      moodLogs: `${base}, date`,
      sleepLogs: `${base}, date`,
      waterLogs: `${base}, date`,
      workouts: `${base}, date`,
      expenses: `${base}, date`,
      budgets: base,
      tasks: base,
      journal: `${base}, date`,
      meta: 'key',
    })
    await old.open()
    await old.table('waterLogs').add({
      id: 'w1',
      date: '2026-03-01',
      glasses: 3,
      userId: null,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      dirty: 1,
    })
    await old.table('meta').put({ key: 'settings', value: { name: 'Asha' } })
    old.close()

    const upgraded = new TrackerDB()
    await upgraded.open()
    expect(upgraded.verno).toBe(7)
    expect(upgraded.tables.map((t) => t.name)).toContain('weightLogs')
    expect(upgraded.tables.map((t) => t.name)).toContain('periodLogs')
    expect(upgraded.tables.map((t) => t.name)).toContain('badHabits')
    expect(upgraded.tables.map((t) => t.name)).toContain('badHabitLogs')
    expect(await upgraded.waterLogs.get('w1')).toMatchObject({ glasses: 3 })
    expect(await upgraded.meta.get('settings')).toEqual({
      key: 'settings',
      value: { name: 'Asha' },
    })
    expect(await upgraded.weightLogs.count()).toBe(0)
    await upgraded.weightLogs.add({
      id: 'x',
      userId: null,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      dirty: 1,
      date: '2026-03-01',
      weightKg: 72,
    })
    expect(await upgraded.weightLogs.where('date').equals('2026-03-01').count()).toBe(1)
    upgraded.close()
    await db.open()
  })
})
