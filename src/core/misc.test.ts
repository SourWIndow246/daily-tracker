import { beforeEach, describe, expect, it, vi } from 'vitest'
import { newId } from './ids'
import { syncBus } from './syncBus'
import { getSyncStatus, setSyncStatus } from './syncStatus'
import { db } from './db'
import { formatMoney, getSettings, setSettings, DEFAULT_SETTINGS } from './settings'
import { rowSchemas, newRowSchemas, settingsSchema } from './schema'

describe('ids', () => {
  it('produces unique uuid v7 values', () => {
    const a = newId()
    const b = newId()
    expect(a).not.toBe(b)
    expect(a[14]).toBe('7')
  })
})

describe('syncBus', () => {
  it('notifies subscribers until they unsubscribe', () => {
    const fn = vi.fn()
    const off = syncBus.subscribe(fn)
    syncBus.notify()
    off()
    syncBus.notify()
    expect(fn).toHaveBeenCalledTimes(1)
  })
})

describe('syncStatus', () => {
  it('starts signed-out and merges patches', () => {
    expect(getSyncStatus().status).toBe('signed-out')
    setSyncStatus({ status: 'idle', lastSyncedAt: 123 })
    expect(getSyncStatus()).toMatchObject({ status: 'idle', lastSyncedAt: 123 })
  })
})

describe('formatMoney', () => {
  it('formats minor units as INR with Indian grouping', () => {
    expect(formatMoney(125000)).toBe('₹1,250')
    expect(formatMoney(0)).toBe('₹0')
    expect(formatMoney(12345678)).toBe('₹1,23,456.78')
    expect(formatMoney(-5050)).toBe('-₹50.50')
    expect(formatMoney(1250)).toBe('₹12.50')
    expect(formatMoney(385900)).toBe('₹3,859')
  })
})

describe('settings store', () => {
  beforeEach(async () => {
    await db.meta.clear()
  })
  it('returns defaults, then persists patches', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS)
    await setSettings({ name: 'Asha', waterGoal: 10 })
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, name: 'Asha', waterGoal: 10 })
  })
  it('rejects invalid patches', async () => {
    await expect(setSettings({ waterGoal: -1 })).rejects.toThrow()
  })
})

describe('schema', () => {
  it('has a row and new-row schema for every table', () => {
    expect(Object.keys(rowSchemas).sort()).toEqual(Object.keys(newRowSchemas).sort())
  })
  it('validates scales and date keys', () => {
    const mood = { date: '2026-01-01', energy: 3, tags: [] }
    expect(newRowSchemas.moodLogs.safeParse({ ...mood, mood: 6 }).success).toBe(false)
    expect(newRowSchemas.moodLogs.safeParse({ ...mood, mood: 5 }).success).toBe(true)
    expect(newRowSchemas.waterLogs.safeParse({ date: '2026-1-1', glasses: 1 }).success).toBe(false)
    const sleep = { date: '2026-01-01', wakeTime: '07:00', hours: 8, quality: 3 }
    expect(newRowSchemas.sleepLogs.safeParse({ ...sleep, bedTime: '25:00' }).success).toBe(false)
  })
  it('validates partial settings', () => {
    expect(settingsSchema.safeParse({ theme: 'neon' }).success).toBe(false)
    expect(settingsSchema.safeParse({ theme: 'dark' }).success).toBe(true)
  })
})
