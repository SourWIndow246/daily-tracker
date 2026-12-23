import { renderHook, waitFor, act } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import {
  create,
  remove,
  restore,
  update,
  upsertForDate,
  useForDate,
  useRows,
  useRowsInRange,
} from './repo'
import { syncBus } from './syncBus'
import type { NewRow } from './types'

const habit = (over: Partial<NewRow<'habits'>> = {}): NewRow<'habits'> => ({
  name: 'Read',
  icon: 'BookOpen',
  color: 'teal',
  schedule: { kind: 'daily' },
  archived: false,
  order: 0,
  ...over,
})
const water = (date: string, glasses: number): NewRow<'waterLogs'> => ({ date, glasses })

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  vi.restoreAllMocks()
})

describe('create', () => {
  it('fills bookkeeping fields', async () => {
    const before = Date.now()
    const row = await create('habits', habit())
    expect(row.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(row.userId).toBeNull()
    expect(row.deletedAt).toBeNull()
    expect(row.dirty).toBe(1)
    expect(row.createdAt).toBeGreaterThanOrEqual(before)
    expect(row.updatedAt).toBe(row.createdAt)
    expect(await db.habits.get(row.id)).toEqual(row)
  })
  it('notifies the sync bus', async () => {
    const spy = vi.fn()
    const off = syncBus.subscribe(spy)
    await create('habits', habit())
    off()
    expect(spy).toHaveBeenCalledTimes(1)
  })
  it('rejects invalid input', async () => {
    await expect(create('habits', habit({ name: '' }))).rejects.toThrow()
    await expect(
      create('expenses', { date: '2026-01-01', amount: 1.5, category: 'x' }),
    ).rejects.toThrow()
    await expect(create('waterLogs', water('not-a-date', 1))).rejects.toThrow()
    expect(await db.habits.count()).toBe(0)
  })
})

describe('update', () => {
  it('patches fields, bumps updatedAt and marks dirty', async () => {
    const row = await create('habits', habit())
    await db.habits.update(row.id, { dirty: 0, updatedAt: 1 })
    await update('habits', row.id, { name: 'Meditate' })
    const next = await db.habits.get(row.id)
    expect(next?.name).toBe('Meditate')
    expect(next?.dirty).toBe(1)
    expect(next?.updatedAt).toBeGreaterThan(1)
    expect(next?.createdAt).toBe(row.createdAt)
  })
  it('is always newer than the version it was made on, also one from a clock that is ahead', async () => {
    const row = await create('habits', habit({ target: 3, unit: 'pages' }))
    const ahead = Date.now() + 180_000
    await db.habits.update(row.id, { updatedAt: ahead })
    await update('habits', row.id, { name: 'Meditate', unit: undefined })
    const next = await db.habits.get(row.id)
    expect(next?.updatedAt).toBe(ahead + 1)
    expect(next && 'unit' in next).toBe(false)
    await remove('habits', row.id)
    expect((await db.habits.get(row.id))?.updatedAt).toBe(ahead + 2)
    await restore('habits', row.id)
    expect((await db.habits.get(row.id))?.updatedAt).toBe(ahead + 3)
  })
  it('rejects invalid patches and unknown ids', async () => {
    const row = await create('habits', habit())
    await expect(update('habits', row.id, { name: '' })).rejects.toThrow()
    await expect(update('habits', 'missing', { name: 'x' })).rejects.toThrow()
  })
})

describe('remove (soft delete)', () => {
  it('sets deletedAt, keeps the row, marks dirty and hides it from reads', async () => {
    const row = await create('habits', habit())
    await db.habits.update(row.id, { dirty: 0 })
    await remove('habits', row.id)
    const stored = await db.habits.get(row.id)
    expect(stored?.deletedAt).not.toBeNull()
    expect(stored?.dirty).toBe(1)
    const { result } = renderHook(() => useRows('habits'))
    await waitFor(() => expect(result.current).toEqual([]))
  })
})

describe('restore (undo a soft delete)', () => {
  it('revives the same row id, bumps updatedAt, marks dirty and notifies', async () => {
    const row = await create('habits', habit())
    await remove('habits', row.id)
    await db.habits.update(row.id, { dirty: 0, updatedAt: 1 })
    const spy = vi.fn()
    const off = syncBus.subscribe(spy)
    await restore('habits', row.id)
    off()
    const stored = await db.habits.get(row.id)
    expect(stored?.deletedAt).toBeNull()
    expect(stored?.dirty).toBe(1)
    expect(stored?.updatedAt).toBeGreaterThan(1)
    expect(stored?.createdAt).toBe(row.createdAt)
    expect(await db.habits.count()).toBe(1)
    expect(spy).toHaveBeenCalledTimes(1)
  })
  it('rejects unknown ids', async () => {
    await expect(restore('habits', 'missing')).rejects.toThrow()
  })
})

describe('upsertForDate', () => {
  it('creates then updates: one live row per day', async () => {
    const a = await upsertForDate('waterLogs', '2026-06-01', water('2026-06-01', 2))
    const b = await upsertForDate('waterLogs', '2026-06-01', water('2026-06-01', 5))
    expect(b.id).toBe(a.id)
    expect(b.glasses).toBe(5)
    expect(await db.waterLogs.where('date').equals('2026-06-01').count()).toBe(1)
  })
  it('is newer than the row it replaces', async () => {
    const a = await upsertForDate('waterLogs', '2026-06-01', water('2026-06-01', 2))
    const ahead = Date.now() + 180_000
    await db.waterLogs.update(a.id, { updatedAt: ahead })
    const b = await upsertForDate('waterLogs', '2026-06-01', water('2026-06-01', 5))
    expect(b.updatedAt).toBe(ahead + 1)
  })
  it('keeps days separate', async () => {
    await upsertForDate('waterLogs', '2026-06-01', water('2026-06-01', 2))
    await upsertForDate('waterLogs', '2026-06-02', water('2026-06-02', 3))
    expect(await db.waterLogs.count()).toBe(2)
  })
  it('forces the date argument onto the row', async () => {
    const row = await upsertForDate('waterLogs', '2026-06-03', water('2026-01-01', 1))
    expect(row.date).toBe('2026-06-03')
  })
  it('revives a soft-deleted row instead of adding a second one', async () => {
    const a = await upsertForDate('waterLogs', '2026-06-01', water('2026-06-01', 2))
    await remove('waterLogs', a.id)
    const b = await upsertForDate('waterLogs', '2026-06-01', water('2026-06-01', 4))
    expect(b.id).toBe(a.id)
    expect(b.deletedAt).toBeNull()
    expect(await db.waterLogs.count()).toBe(1)
  })
  it('clears a field passed as undefined and keeps one left out', async () => {
    const mood = { date: '2026-06-01', mood: 2 as const, energy: 3 as const, tags: [] as string[] }
    await upsertForDate('moodLogs', '2026-06-01', { ...mood, note: 'sad' })
    const cleared = await upsertForDate('moodLogs', '2026-06-01', { ...mood, note: undefined })
    expect(cleared.note).toBeUndefined()
    expect((await db.moodLogs.get(cleared.id))?.note).toBeUndefined()
    await upsertForDate('moodLogs', '2026-06-01', { ...mood, note: 'ok' })
    const kept = await upsertForDate('moodLogs', '2026-06-01', { ...mood, mood: 4 })
    expect(kept.note).toBe('ok')
  })
  it("does not bring back a deleted entry's values when the day is logged again", async () => {
    const mood = { date: '2026-06-01', mood: 2 as const, energy: 3 as const, tags: [] as string[] }
    const a = await upsertForDate('moodLogs', '2026-06-01', { ...mood, note: 'old note' })
    await remove('moodLogs', a.id)
    const b = await upsertForDate('moodLogs', '2026-06-01', mood)
    expect(b.id).toBe(a.id)
    expect(b.note).toBeUndefined()
  })
  it('stays at one row under concurrent calls', async () => {
    await Promise.all([
      upsertForDate('waterLogs', '2026-06-01', water('2026-06-01', 1)),
      upsertForDate('waterLogs', '2026-06-01', water('2026-06-01', 2)),
      upsertForDate('waterLogs', '2026-06-01', water('2026-06-01', 3)),
    ])
    expect(await db.waterLogs.count()).toBe(1)
  })
})

describe('live hooks', () => {
  it('useRows applies the filter and reacts to writes', async () => {
    await create('habits', habit({ name: 'A' }))
    const { result } = renderHook(() => useRows('habits', (h) => h.name === 'B'))
    await waitFor(() => expect(result.current).toEqual([]))
    await act(async () => {
      await create('habits', habit({ name: 'B' }))
    })
    await waitFor(() => expect(result.current?.map((h) => h.name)).toEqual(['B']))
  })
  it('useRowsInRange returns only live rows inside the range', async () => {
    await create('expenses', { date: '2026-06-01', amount: 100, category: 'food' })
    await create('expenses', { date: '2026-06-15', amount: 200, category: 'food' })
    await create('expenses', { date: '2026-07-01', amount: 300, category: 'food' })
    const gone = await create('expenses', { date: '2026-06-10', amount: 400, category: 'food' })
    await remove('expenses', gone.id)
    const { result } = renderHook(() => useRowsInRange('expenses', '2026-06-01', '2026-06-30'))
    await waitFor(() => expect(result.current?.map((e) => e.amount)).toEqual([100, 200]))
  })
  it('useForDate is undefined while loading, null when absent, the row when present', async () => {
    const { result } = renderHook(() => useForDate('waterLogs', '2026-06-01'))
    expect(result.current).toBeUndefined()
    await waitFor(() => expect(result.current).toBeNull())
    await act(async () => {
      await upsertForDate('waterLogs', '2026-06-01', water('2026-06-01', 3))
    })
    await waitFor(() => expect(result.current?.glasses).toBe(3))
  })
})
