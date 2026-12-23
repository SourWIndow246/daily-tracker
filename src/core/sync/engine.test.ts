import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, tableOf } from '../db'
import { create, remove, update, upsertForDate } from '../repo'
import { getSettings, setSettings } from '../settings'
import { TABLE_NAMES, type NewRow } from '../types'
import { dedupeDailyRows, syncOnce } from './engine'
import { createMemoryBackend, type MemoryBackend } from './memoryAdapter'

const habit = (name = 'Read'): NewRow<'habits'> => ({
  name,
  icon: 'BookOpen',
  color: 'teal',
  schedule: { kind: 'daily' },
  archived: false,
  order: 0,
})

// ---- Two "devices" share the one fake IndexedDB by swapping its contents in and out. ----
type Snapshot = Record<string, unknown[]>
const snapshots = new Map<string, Snapshot>()

async function dump(): Promise<Snapshot> {
  const out: Snapshot = {}
  for (const t of db.tables) out[t.name] = await t.toArray()
  return out
}
async function load(snap: Snapshot): Promise<void> {
  for (const t of db.tables) {
    await t.clear()
    await t.bulkPut(snap[t.name] ?? [])
  }
}
let current = 'A'
/** Switch the active device: park the current one's data, restore the other's. */
async function useDevice(name: string): Promise<void> {
  if (name === current) return
  snapshots.set(current, await dump())
  await load(snapshots.get(name) ?? {})
  current = name
}

let backend: MemoryBackend
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  snapshots.clear()
  current = 'A'
  backend = createMemoryBackend()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

const ME = 'user:me@example.com'

async function signedIn(email = 'me@example.com') {
  const adapter = backend.device()
  await adapter.signInAs(email)
  return adapter
}

describe('syncOnce', () => {
  it('stays local when nobody is signed in', async () => {
    const adapter = backend.device()
    await create('habits', habit())
    const res = await syncOnce(adapter)
    expect(res.signedIn).toBe(false)
    expect(backend.pushCalls).toBe(0)
    expect((await tableOf('habits').toArray())[0]?.dirty).toBe(1)
  })

  it('claims local rows on first sign-in, pushes them and clears dirty', async () => {
    const row = await create('habits', habit())
    const adapter = await signedIn()
    const res = await syncOnce(adapter)
    expect(res).toMatchObject({ signedIn: true, pushed: 1 })
    const local = await tableOf('habits').get(row.id)
    expect(local).toMatchObject({ userId: ME, dirty: 0 })
    expect(backend.rows(ME, 'habits')).toHaveLength(1)
  })

  it('the newer edit wins when two devices change the same row', async () => {
    const now = vi.spyOn(Date, 'now')
    const a = await signedIn()
    now.mockReturnValue(1_000)
    const row = await create('habits', habit('Read'))
    await syncOnce(a)
    const b = await signedIn()

    await useDevice('B')
    await syncOnce(b)
    now.mockReturnValue(3_000)
    await update('habits', row.id, { name: 'From B' }) // newer
    await syncOnce(b)

    await useDevice('A')
    now.mockReturnValue(2_000)
    await update('habits', row.id, { name: 'From A' }) // older, but synced later
    await syncOnce(a)
    expect((await tableOf('habits').get(row.id))?.name).toBe('From B')

    await useDevice('B')
    await syncOnce(b)
    expect((await tableOf('habits').get(row.id))?.name).toBe('From B')
    expect(backend.rows(ME, 'habits')[0]?.name).toBe('From B')
  })

  it('queues writes while offline and delivers them on reconnect', async () => {
    const adapter = await signedIn()
    backend.online = false
    await create('habits', habit('One'))
    await create('habits', habit('Two'))
    await expect(syncOnce(adapter)).rejects.toThrow('Network request failed')
    expect(await tableOf('habits').where('dirty').equals(1).count()).toBe(2)

    backend.online = true
    const res = await syncOnce(adapter)
    expect(res.pushed).toBe(2)
    expect(await tableOf('habits').where('dirty').equals(1).count()).toBe(0)
    expect(backend.rows(ME, 'habits')).toHaveLength(2)
  })

  it('syncs the rest when the server lacks a table, and that table once it is there', async () => {
    const adapter = await signedIn()
    backend.missing.add('naps')
    await create('habits', habit())
    await create('naps', { date: '2026-03-04', minutes: 20 })
    const first = await syncOnce(adapter)
    expect(first).toMatchObject({ pushed: 1, rejected: 0, missing: ['naps'] })
    expect(backend.rows(ME, 'habits')).toHaveLength(1)
    expect((await db.naps.toArray())[0]?.dirty).toBe(1)

    // Meanwhile another device, on a newer server, has long since saved a nap of its own.
    backend.missing.clear()
    const id = '00000000-0000-4000-8000-000000000001'
    backend.inject(ME, 'naps', {
      ...{ id, userId: ME, createdAt: 1, updatedAt: 1, deletedAt: null },
      ...{ date: '2026-03-01', minutes: 45 },
    })
    const second = await syncOnce(adapter)
    expect(second).toMatchObject({ pushed: 1, missing: [] })
    expect(backend.rows(ME, 'naps')).toHaveLength(2)
    expect((await db.naps.get(id))?.minutes).toBe(45)
  })

  it('reads a table that is new to this app from its start', async () => {
    const adapter = await signedIn()
    await create('habits', habit())
    await syncOnce(adapter)
    await syncOnce(adapter)
    const { value } = (await db.meta.get('sync.cursors.v2')) as { value: Record<string, number> }
    delete value.naps
    await db.meta.put({ key: 'sync.cursors.v2', value })
    const pull = vi.spyOn(adapter, 'pull')
    await syncOnce(adapter)
    expect(pull).toHaveBeenCalledWith('naps', 0)
  })

  it('propagates a soft delete to the other device', async () => {
    const a = await signedIn()
    const row = await create('habits', habit())
    await syncOnce(a)
    const b = await signedIn()
    await useDevice('B')
    await syncOnce(b)
    expect((await tableOf('habits').get(row.id))?.deletedAt).toBeNull()

    await useDevice('A')
    await remove('habits', row.id)
    await syncOnce(a)
    await useDevice('B')
    await syncOnce(b)
    expect((await tableOf('habits').get(row.id))?.deletedAt).not.toBeNull()
  })

  it('keeps an edit made while the push was in flight', async () => {
    const adapter = await signedIn()
    const row = await create('habits', habit('Before'))
    const stamp = row.updatedAt
    backend.onPush = async () => {
      backend.onPush = null
      // Make sure the edit gets a later timestamp than the row being pushed.
      vi.spyOn(Date, 'now').mockReturnValue(stamp + 10)
      await update('habits', row.id, { name: 'During' })
    }
    await syncOnce(adapter)
    const local = await tableOf('habits').get(row.id)
    expect(local).toMatchObject({ name: 'During', dirty: 1 }) // not marked clean

    await syncOnce(adapter)
    expect(await tableOf('habits').get(row.id)).toMatchObject({ dirty: 0 })
    expect(backend.rows(ME, 'habits')[0]?.name).toBe('During')
  })

  it('drops and logs a malformed remote row but keeps the good ones', async () => {
    const adapter = await signedIn()
    const base = { userId: ME, createdAt: 1, updatedAt: 5, deletedAt: null }
    backend.inject(ME, 'expenses', {
      ...base,
      id: '0190a1a0-0000-7000-8000-000000000001',
      date: '2026-01-02',
      amount: 1.5, // not an integer
      category: 'Food',
    })
    backend.inject(ME, 'expenses', {
      ...base,
      id: '0190a1a0-0000-7000-8000-000000000002',
      date: '2026-01-02',
      amount: 250,
      category: 'Food',
    })
    const res = await syncOnce(adapter)
    expect(res.invalid).toBe(1)
    const rows = await tableOf('expenses').toArray()
    expect(rows.map((r) => r.amount)).toEqual([250])
    expect(console.warn).toHaveBeenCalled()
  })

  it("keeps a cursor per table so a later table cannot skip an earlier table's new rows", async () => {
    const real = await signedIn()
    const { TABLE_NAMES } = await import('../types')
    const first = TABLE_NAMES[0]
    const last = TABLE_NAMES[TABLE_NAMES.length - 1]
    const late = Date.now()
    const calls: [string, number][] = []
    let pass = 1
    const adapter = {
      ...real,
      pull(table: (typeof TABLE_NAMES)[number], since: number) {
        calls.push([table, since])
        // Pass 1: the last table has a row stamped well after the first table was pulled.
        const cursor = pass === 1 && table === last ? late : since
        return Promise.resolve({ rows: [], cursor })
      },
    }
    await syncOnce(adapter)
    pass = 2
    calls.length = 0
    await syncOnce(adapter)
    const sinceFor = (t: string | undefined) => calls.find(([name]) => name === t)?.[1]
    // The first table resumes from where IT was, not from the last table's newer cursor.
    expect(sinceFor(first)).toBe(0)
    expect(sinceFor(last)).toBeGreaterThan(0)
    expect((await getSettings()).lastPulledAt).toBe(late)
  })

  it('reads a table it has never read from the start, however far the others have got', async () => {
    const real = await signedIn()
    const { TABLE_NAMES } = await import('../types')
    const added = TABLE_NAMES[TABLE_NAMES.length - 1]
    const late = Date.now()
    const calls: [string, number][] = []
    const adapter = {
      ...real,
      pull(table: (typeof TABLE_NAMES)[number], since: number) {
        calls.push([table, since])
        return Promise.resolve({ rows: [], cursor: late })
      },
    }
    await syncOnce(adapter)
    // As left by a version that did not know the last table yet.
    const kept = (await db.meta.toArray()).find((m) => m.key.startsWith('sync.cursors'))
    const cursors = { ...(kept?.value as Record<string, number>) }
    delete cursors[added as string]
    await db.meta.put({ key: kept?.key as string, value: cursors })
    calls.length = 0
    await syncOnce(adapter)
    expect(calls.find(([name]) => name === added)?.[1]).toBe(0)
  })

  it('advances the cursor and picks up later changes from another device', async () => {
    const a = await signedIn()
    await create('habits', habit())
    await syncOnce(a)
    await syncOnce(a) // the first pass only pushes; the next one pulls our own rows back
    const first = (await getSettings()).lastPulledAt
    expect(first).toBeGreaterThan(0)

    const b = await signedIn()
    await useDevice('B')
    await syncOnce(b)
    await create('habits', habit('Later'))
    await syncOnce(b)

    await useDevice('A')
    const res = await syncOnce(a)
    expect(res.pulled).toBeGreaterThanOrEqual(1)
    expect((await getSettings()).lastPulledAt).toBeGreaterThan(first)
    expect(await tableOf('habits').count()).toBe(2)
  })

  it('removes another account rows instead of merging them when a different user signs in', async () => {
    const mine = await create('habits', habit('Mine'))
    const theirs = await create('habits', habit('Theirs'))
    await tableOf('habits').update(theirs.id, { userId: 'someone-else', dirty: 1 })
    const adapter = await signedIn()
    const res = await syncOnce(adapter)
    expect(await tableOf('habits').get(theirs.id)).toBeUndefined()
    expect(await tableOf('habits').get(mine.id)).toMatchObject({ userId: ME, dirty: 0 })
    expect(res.pushed).toBe(1)
    expect(backend.rows(ME, 'habits').map((r) => r.id)).toEqual([mine.id])
  })

  it('syncs weight logs, and keeps every entry when a day has several (it is not a daily table)', async () => {
    const adapter = await signedIn()
    await create('weightLogs', { date: '2026-03-01', weightKg: 72.4, time: '07:00' })
    await create('weightLogs', {
      date: '2026-03-01',
      weightKg: 72.9,
      time: '21:00',
      source: 'manual',
    })
    const res = await syncOnce(adapter)
    expect(res).toMatchObject({ pushed: 2, rejected: 0, invalid: 0 })
    expect(backend.rows(ME, 'weightLogs')).toHaveLength(2)
    const live = (await tableOf('weightLogs').toArray()).filter((r) => r.deletedAt === null)
    expect(live).toHaveLength(2)
    expect(live.every((r) => r.dirty === 0)).toBe(true)
    // A second pass pulls the same rows back without duplicating or retiring any.
    await syncOnce(adapter)
    expect(
      (await tableOf('weightLogs').toArray()).filter((r) => r.deletedAt === null),
    ).toHaveLength(2)
  })

  it('syncs period logs, and retires a duplicate day made on two devices (it is a daily table)', async () => {
    const adapter = await signedIn()
    await create('periodLogs', {
      date: '2026-03-01',
      flow: 'heavy',
      symptoms: ['cramps'],
      note: 'x',
    })
    expect(await syncOnce(adapter)).toMatchObject({ pushed: 1, rejected: 0, invalid: 0 })
    expect(backend.rows(ME, 'periodLogs')).toHaveLength(1)
    const second = await create('periodLogs', { date: '2026-03-01', flow: 'light', symptoms: [] })
    await syncOnce(adapter)
    const live = (await tableOf('periodLogs').toArray()).filter((r) => r.deletedAt === null)
    expect(live).toHaveLength(1)
    expect(live[0]?.id).toBe(second.id)
  })

  it('syncs bad habits and their clean-day logs', async () => {
    const adapter = await signedIn()
    const h = await create('badHabits', {
      name: 'Doomscrolling',
      note: 'sleep',
      archived: false,
      order: 0,
    })
    await create('badHabitLogs', { badHabitId: h.id, date: '2026-03-01', clean: true })
    expect(await syncOnce(adapter)).toMatchObject({ pushed: 2, rejected: 0, invalid: 0 })
    expect(backend.rows(ME, 'badHabits')).toHaveLength(1)
    expect(backend.rows(ME, 'badHabitLogs')).toHaveLength(1)
    await update('badHabits', h.id, { note: undefined })
    await syncOnce(adapter)
    const back = (await tableOf('badHabits').toArray())[0]
    expect(back).not.toHaveProperty('note')
    expect(back?.dirty).toBe(0)
  })

  it('syncs step logs and retires a duplicate day made on two devices (daily table)', async () => {
    const adapter = await signedIn()
    const typed = await create('stepLogs', { date: '2026-03-01', steps: 4000, source: 'manual' })
    expect(await syncOnce(adapter)).toMatchObject({ pushed: 1, rejected: 0, invalid: 0 })
    expect(backend.rows(ME, 'stepLogs')).toHaveLength(1)
    await create('stepLogs', {
      date: '2026-03-01',
      steps: 9000,
      source: 'health-connect',
    })
    await syncOnce(adapter)
    const live = (await tableOf('stepLogs').toArray()).filter((r) => r.deletedAt === null)
    expect(live).toHaveLength(1)
    expect(live[0]?.id).toBe(typed.id) // what the person typed beats a sensor
  })

  it('upsertForDate keeps one step row per day', async () => {
    await upsertForDate('stepLogs', '2026-03-02', {
      date: '2026-03-02',
      steps: 1,
      source: 'manual',
    })
    await upsertForDate('stepLogs', '2026-03-02', {
      date: '2026-03-02',
      steps: 2,
      source: 'manual',
    })
    const rows = await tableOf('stepLogs').toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0]?.steps).toBe(2)
  })

  it('syncs medications, their dose logs and an open-ended pause to a second device', async () => {
    const adapter = await signedIn()
    const m = await create('medications', {
      name: 'Vitamin D',
      times: ['08:00', '20:00'],
      archived: false,
      order: 0,
    })
    await create('medLogs', { medicationId: m.id, date: '2026-03-01', slot: 1, taken: true })
    await create('pauses', { from: '2026-03-01', until: null })
    expect(await syncOnce(adapter)).toMatchObject({ pushed: 3, rejected: 0, invalid: 0 })
    expect(backend.rows(ME, 'medications')).toHaveLength(1)
    expect(backend.rows(ME, 'medLogs')).toHaveLength(1)
    await useDevice('B')
    const b = backend.device()
    await b.signInAs('me@example.com')
    expect(await syncOnce(b)).toMatchObject({ pulled: 3, invalid: 0 })
    expect((await tableOf('pauses').toArray())[0]?.until).toBeNull()
    expect((await tableOf('medications').toArray())[0]?.times).toEqual(['08:00', '20:00'])
  })

  it('keeps pushing the rest of a table when one row is refused, and says so', async () => {
    const adapter = await signedIn()
    const rows = [
      await create('habits', habit('A')),
      await create('habits', habit('Bad')),
      await create('habits', habit('C')),
    ]
    await create('waterLogs', { date: '2026-03-01', glasses: 2 })
    const bad = rows[1]?.id ?? ''
    expect(bad).not.toBe('')
    backend.rejectIds.add(bad)
    const res = await syncOnce(adapter)
    expect(res).toMatchObject({ pushed: 3, rejected: 1 })
    expect(backend.rows(ME, 'habits').map((r) => r.id)).not.toContain(bad)
    expect(backend.rows(ME, 'habits')).toHaveLength(2)
    expect(backend.rows(ME, 'waterLogs')).toHaveLength(1)
    expect((await tableOf('habits').get(bad))?.dirty).toBe(1) // stays queued
    // Log shows table and id only, never contents.
    const logged = vi.mocked(console.warn).mock.calls.flat().join(' ')
    expect(logged).toContain(bad)
    expect(logged).not.toContain('Bad')
  })

  it('does not hide a dropped connection behind per-row retries', async () => {
    const adapter = await signedIn()
    await create('habits', habit('A'))
    await create('habits', habit('B'))
    backend.online = false
    await expect(syncOnce(adapter)).rejects.toThrow('Network request failed')
  })

  it('drops remote rows stamped more than a day in the future', async () => {
    const adapter = await signedIn()
    const base = { userId: ME, createdAt: 1, deletedAt: null }
    backend.inject(ME, 'expenses', {
      ...base,
      id: '0190a1a0-0000-7000-8000-000000000001',
      updatedAt: Date.now() + 2 * 86_400_000,
      date: '2026-01-02',
      amount: 5,
      category: 'Food',
    })
    backend.inject(ME, 'expenses', {
      ...base,
      id: '0190a1a0-0000-7000-8000-000000000002',
      updatedAt: Date.now(),
      date: '2026-01-02',
      amount: 6,
      category: 'Food',
    })
    const res = await syncOnce(adapter)
    expect(res.invalid).toBe(1)
    expect((await tableOf('expenses').toArray()).map((r) => r.amount)).toEqual([6])
  })

  it('restarts the pull cursor when a different account signs in', async () => {
    const one = await signedIn('one@example.com')
    await create('habits', habit())
    await syncOnce(one)
    await syncOnce(one)
    expect((await getSettings()).lastPulledAt).toBeGreaterThan(0)
    const two = await signedIn('two@example.com')
    await syncOnce(two)
    // Account two's server is empty, so the cursor restarts from zero instead of carrying over.
    expect((await getSettings()).lastPulledAt).toBe(0)
  })

  it('skips rows that can never be valid on the server instead of blocking the queue', async () => {
    const good = await create('habits', habit('Good'))
    const bad = await create('habits', habit('Bad'))
    await tableOf('habits').delete(bad.id)
    await tableOf('habits').add({ ...bad, id: 'not-a-uuid' })
    const adapter = await signedIn()
    const res = await syncOnce(adapter)
    expect(res.invalid).toBe(1)
    expect(res.pushed).toBe(1)
    expect(backend.rows(ME, 'habits').map((r) => r.id)).toEqual([good.id])
  })
})

describe('moving to another server', () => {
  const day = '2026-03-01'
  /** Everything synced to one server, then the app is built for another where the account has the same id. */
  async function moveServer(from: string | undefined) {
    backend.server = from
    await syncOnce(await signedIn())
    expect(await tableOf('habits').where('dirty').equals(1).count()).toBe(0)
    const old = backend
    backend = createMemoryBackend()
    backend.server = 'https://new.example'
    return { old, adapter: await signedIn() }
  }

  it('uploads what only the old server had been given', async () => {
    const row = await create('habits', habit())
    const { adapter } = await moveServer('https://old.example')
    const res = await syncOnce(adapter)
    expect(res.pushed).toBe(1)
    expect(backend.rows(ME, 'habits').map((r) => r.id)).toEqual([row.id])
    expect(await tableOf('habits').get(row.id)).toMatchObject({ dirty: 0 })
  })

  it('does so for a database from before the server was remembered', async () => {
    await create('habits', habit())
    const { adapter } = await moveServer(undefined)
    expect((await syncOnce(adapter)).pushed).toBe(1)
    expect(backend.rows(ME, 'habits')).toHaveLength(1)
  })

  it('never leaves the new server without a live row for a day both had', async () => {
    await upsertForDate('waterLogs', day, { date: day, glasses: 1 })
    const { adapter } = await moveServer('https://old.example')
    const id = '00000000-0000-4000-8000-000000000001'
    backend.inject(ME, 'waterLogs', {
      ...{ id, userId: ME, createdAt: 1, updatedAt: 1, deletedAt: null },
      ...{ date: day, glasses: 6 },
    })
    await syncOnce(adapter)
    const live = backend.rows(ME, 'waterLogs').filter((r) => r.deletedAt === null)
    expect(live.map((r) => r.glasses)).toEqual([1])
  })

  it('reads from the start, keeps newer copies there and sends nothing it already has', async () => {
    const same = await create('habits', habit('Same'))
    const stale = await create('habits', habit('Old name'))
    const { old, adapter } = await moveServer('https://old.example')
    for (const row of old.rows(ME, 'habits')) {
      const newer = { ...row, name: 'New name', updatedAt: stale.updatedAt + 5 }
      backend.inject(ME, 'habits', row.id === stale.id ? newer : row)
    }
    // How far the old server had been read says nothing about this one.
    const value = Object.fromEntries(TABLE_NAMES.map((t) => [t, 1_000_000]))
    await db.meta.put({ key: 'sync.cursors.v2', value })
    await setSettings({ lastPulledAt: 1_000_000 })
    const res = await syncOnce(adapter)
    expect(res.pushed).toBe(0)
    expect((await tableOf('habits').get(stale.id))?.name).toBe('New name')
    expect(await tableOf('habits').get(same.id)).toMatchObject({ name: 'Same', dirty: 0 })
  })

  it('offers everything only once', async () => {
    await create('habits', habit())
    const { adapter } = await moveServer('https://old.example')
    await syncOnce(adapter)
    const calls = backend.pushCalls
    const pull = vi.spyOn(adapter, 'pull')
    expect((await syncOnce(adapter)).pushed).toBe(0)
    expect(backend.pushCalls).toBe(calls)
    expect(pull).toHaveBeenCalledTimes(TABLE_NAMES.length)
    expect(await tableOf('habits').where('dirty').equals(1).count()).toBe(0)
  })

  it('starts over when the first pass there breaks off', async () => {
    await create('habits', habit())
    const { adapter } = await moveServer('https://old.example')
    backend.online = false
    await expect(syncOnce(adapter)).rejects.toThrow('Network request failed')
    backend.online = true
    expect((await syncOnce(adapter)).pushed).toBe(1)
  })
})

describe('dedupeDailyRows', () => {
  it('leaves one live row when two devices logged the same day', async () => {
    const a = await signedIn()
    await upsertForDate('waterLogs', '2026-03-01', { date: '2026-03-01', glasses: 3 })
    await syncOnce(a)
    const b = await signedIn()
    await useDevice('B')
    // B never saw A's row: it logged the same day on its own, a moment later.
    await upsertForDate('waterLogs', '2026-03-01', { date: '2026-03-01', glasses: 5 })
    await syncOnce(b)
    await useDevice('A')
    await syncOnce(a)
    const live = (await tableOf('waterLogs').toArray()).filter((r) => r.deletedAt === null)
    expect(live).toHaveLength(1)
  })

  it('keeps the newest row and returns how many it retired', async () => {
    const t = tableOf('waterLogs')
    const base = { userId: null, createdAt: 1, deletedAt: null, dirty: 0 as const, date: 'd' }
    await t.bulkAdd([
      { ...base, id: 'a', updatedAt: 1, glasses: 1 },
      { ...base, id: 'b', updatedAt: 2, glasses: 2 },
    ])
    expect(await dedupeDailyRows('waterLogs')).toBe(1)
    expect((await t.get('b'))?.deletedAt).toBeNull()
    expect((await t.get('a'))?.deletedAt).not.toBeNull()
  })

  it('keeps a night typed by hand over one a phone added later', async () => {
    const t = tableOf('sleepLogs')
    const base = {
      userId: null,
      createdAt: 1,
      deletedAt: null,
      dirty: 0 as const,
      date: '2026-03-01',
      wakeTime: '06:00',
      quality: 3 as const,
    }
    await t.bulkAdd([
      { ...base, id: 'typed', updatedAt: 1, bedTime: '22:00', hours: 8 },
      {
        ...base,
        id: 'read',
        updatedAt: 9,
        bedTime: '23:00',
        hours: 7,
        source: 'health-connect' as const,
      },
    ])
    await dedupeDailyRows('sleepLogs')
    expect((await t.get('typed'))?.deletedAt).toBeNull()
    expect((await t.get('read'))?.deletedAt).not.toBeNull()
  })

  it('joins two journal entries for one day, the earlier first, once', async () => {
    const t = tableOf('journal')
    const base = { userId: null, deletedAt: null, dirty: 0 as const, date: '2026-03-01' }
    await t.bulkAdd([
      { ...base, id: 'a', createdAt: 1, updatedAt: 1, body: 'A long morning entry.' },
      { ...base, id: 'b', createdAt: 2, updatedAt: 9, body: 'One line in the evening.' },
    ])
    expect(await dedupeDailyRows('journal')).toBe(1)
    expect(await dedupeDailyRows('journal')).toBe(0)
    const kept = await t.get('b')
    expect(kept?.body).toBe('A long morning entry.\n\nOne line in the evening.')
    expect(kept?.dirty).toBe(1)
    expect(kept?.updatedAt).toBeGreaterThan(9)
  })

  it('does not double text one entry already holds', async () => {
    const t = tableOf('journal')
    const base = { userId: null, deletedAt: null, dirty: 0 as const, date: '2026-03-01' }
    await t.bulkAdd([
      { ...base, id: 'a', createdAt: 1, updatedAt: 1, body: 'Hello' },
      { ...base, id: 'b', createdAt: 2, updatedAt: 9, body: 'Hello again' },
    ])
    await dedupeDailyRows('journal')
    expect((await t.get('b'))?.body).toBe('Hello again')
  })
})
