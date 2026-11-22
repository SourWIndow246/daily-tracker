import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { create, upsertForDate } from '@/core/repo'
import { DEFAULT_SETTINGS, getSettings, setSettings } from '@/core/settings'
import { buildExport } from '@/features/settings/dataTransfer'
import { createRepoStore } from './hc.store'
import { runSync } from './hc.sync'
import type { HealthConnectPlugin } from './hc.types'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const range = { startDate: '2025-03-01', endDate: '2025-03-31' }

function plugin(): Pick<
  HealthConnectPlugin,
  'getStatus' | 'readSteps' | 'readSleep' | 'readWeight'
> {
  const bed = Date.UTC(2025, 2, 10, 17, 30)
  return {
    getStatus: () =>
      Promise.resolve({ status: 'available', granted: ['steps', 'sleep', 'weight'] }),
    readSteps: () => Promise.resolve({ days: [{ date: '2025-03-10', steps: 7000 }] }),
    readSleep: () =>
      Promise.resolve({
        sessions: [
          {
            startMs: bed,
            endMs: bed + 7 * 3_600_000,
            startOffsetSec: 19_800,
            endOffsetSec: 19_800,
            awakeMs: 0,
          },
        ],
      }),
    readWeight: () => Promise.resolve({ records: [{ timeMs: bed, offsetSec: 19_800, kg: 70.5 }] }),
  }
}

async function sync(force = true) {
  await setSettings({
    healthConnect: { enabled: true, steps: true, sleep: true, weight: true, lastSyncAt: null },
  })
  return runSync(
    {
      plugin: plugin(),
      store: createRepoStore(),
      load: async () => (await getSettings()).healthConnect,
      save: async (p) => {
        await setSettings({ healthConnect: { ...(await getSettings()).healthConnect, ...p } })
      },
      now: () => 9_000_000,
      today: () => '2025-03-11',
    },
    { force },
  )
}

describe('Health Connect store', () => {
  it('writes steps, sleep and weight through the repo, with their source', async () => {
    const out = await sync()
    expect(out.state).toBe('synced')
    expect((await db.stepLogs.toArray())[0]).toMatchObject({
      steps: 7000,
      source: 'health-connect',
      dirty: 1,
    })
    expect((await db.sleepLogs.toArray())[0]).toMatchObject({
      date: '2025-03-11',
      quality: 3,
      source: 'health-connect',
    })
    expect((await db.weightLogs.toArray())[0]).toMatchObject({
      weightKg: 70.5,
      time: '23:00',
      source: 'health-connect',
    })
    expect((await getSettings()).healthConnect.lastSyncAt).toBe(9_000_000)
  })

  it('a second sync adds nothing (one live row per day, weight deduped)', async () => {
    await sync()
    const again = await sync()
    expect(again.written).toEqual({ steps: 0, sleep: 0, weight: 0 })
    expect(await db.stepLogs.count()).toBe(1)
    expect(await db.weightLogs.count()).toBe(1)
  })

  it('leaves manual steps and sleep alone', async () => {
    await upsertForDate('stepLogs', '2025-03-10', {
      date: '2025-03-10',
      steps: 1234,
      source: 'manual',
    })
    await upsertForDate('sleepLogs', '2025-03-11', {
      date: '2025-03-11',
      bedTime: '22:00',
      wakeTime: '05:00',
      hours: 7,
      quality: 5,
      source: 'manual',
    })
    await sync()
    expect((await db.stepLogs.toArray())[0]?.steps).toBe(1234)
    expect((await db.sleepLogs.toArray())[0]?.quality).toBe(5)
  })

  it('treats a sleep row without a source as manual, and skips a weight already stored', async () => {
    await upsertForDate('sleepLogs', '2025-03-11', {
      date: '2025-03-11',
      bedTime: '22:00',
      wakeTime: '05:00',
      hours: 7,
      quality: 2,
    })
    await create('weightLogs', {
      date: '2025-03-10',
      time: '23:00',
      weightKg: 70.5,
      source: 'manual',
    })
    await sync()
    expect((await db.sleepLogs.toArray())[0]?.quality).toBe(2)
    expect(await db.weightLogs.count()).toBe(1)
  })

  it('ignores soft-deleted rows when looking for manual entries', async () => {
    const row = await upsertForDate('stepLogs', '2025-03-10', {
      date: '2025-03-10',
      steps: 5,
      source: 'manual',
    })
    await db.stepLogs.update(row.id, { deletedAt: Date.now() })
    expect((await createRepoStore().stepsIn(range)).size).toBe(0)
  })
})

describe('healthConnect setting', () => {
  it('defaults to disconnected and is never exported', async () => {
    expect(DEFAULT_SETTINGS.healthConnect.enabled).toBe(false)
    expect(DEFAULT_SETTINGS.stepsGoal).toBe(10_000)
    await setSettings({ healthConnect: { ...DEFAULT_SETTINGS.healthConnect, enabled: true } })
    const file = await buildExport()
    expect(file.settings).not.toHaveProperty('healthConnect')
    expect(vi.isMockFunction(setSettings)).toBe(false)
  })
})
