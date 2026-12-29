import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db'
import { create } from '../repo'
import { getSyncStatus, setSyncStatus, subscribeSyncStatus } from '../syncStatus'
import { createSyncController, isNetworkError, type SyncController } from './controller'
import { createMemoryBackend, type MemoryAdapter, type MemoryBackend } from './memoryAdapter'
import type { SyncAdapter } from './types'

const FAST = { debounceMs: 15, intervalMs: 10_000, backoffBaseMs: 20, backoffMaxMs: 80 }
const habit = {
  name: 'Read',
  icon: 'BookOpen',
  color: 'teal' as const,
  schedule: { kind: 'daily' as const },
  archived: false,
  order: 0,
}

let backend: MemoryBackend
let adapter: MemoryAdapter
let controller: SyncController | null = null

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  setSyncStatus({ status: 'signed-out', lastSyncedAt: null, error: null })
  backend = createMemoryBackend()
  adapter = backend.device()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  controller?.stop()
  controller = null
  vi.restoreAllMocks()
})

const start = (a: SyncAdapter | null = adapter) =>
  (controller = createSyncController({ adapter: a, ...FAST }))

describe('createSyncController', () => {
  it('stays local-only without an adapter and never errors', async () => {
    const c = start(null)
    await c.syncNow()
    expect(getSyncStatus()).toMatchObject({ status: 'signed-out', error: null })
  })

  it('reports signed-out while nobody is signed in', async () => {
    const c = start()
    await c.syncNow()
    expect(getSyncStatus().status).toBe('signed-out')
  })

  it('syncs at start when signed in and records the time', async () => {
    await adapter.signInAs('me@example.com')
    await create('habits', habit)
    start()
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('idle'))
    expect(getSyncStatus().lastSyncedAt).not.toBeNull()
    expect(backend.rows('user:me@example.com', 'habits')).toHaveLength(1)
  })

  it('says what stays behind when the server lacks a table', async () => {
    await adapter.signInAs('me@example.com')
    backend.missing.add('habitLogs')
    await create('habits', habit)
    start()
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('partial'))
    expect(getSyncStatus().error).toContain('except habit logs')
    expect(getSyncStatus().lastSyncedAt).not.toBeNull()
    backend.missing.clear()
    await controller?.syncNow()
    expect(getSyncStatus()).toMatchObject({ status: 'idle', error: null })
  })

  it('batches a burst of writes into one push after the debounce', async () => {
    await adapter.signInAs('me@example.com')
    start()
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('idle'))
    await create('habits', { ...habit, name: 'One' })
    await create('habits', { ...habit, name: 'Two' })
    await create('habits', { ...habit, name: 'Three' })
    await vi.waitFor(() => expect(backend.rows('user:me@example.com', 'habits')).toHaveLength(3))
    expect(backend.pushCalls).toBe(1)
  })

  it('never runs two passes at once', async () => {
    await adapter.signInAs('me@example.com')
    let active = 0
    let overlapped = false
    const slow: SyncAdapter = {
      ...adapter,
      pull: async (t, since) => {
        active++
        if (active > 1) overlapped = true
        await new Promise((r) => setTimeout(r, 10))
        const res = await adapter.pull(t, since)
        active--
        return res
      },
    }
    const c = start(slow)
    await Promise.all([c.syncNow(), c.syncNow(), c.syncNow()])
    expect(overlapped).toBe(false)
  })

  it('reads a dropped connection as offline first, then as an error, then recovers', async () => {
    await adapter.signInAs('me@example.com')
    await create('habits', habit)
    backend.online = false
    const seen: string[] = []
    const unsub = subscribeSyncStatus((s) => seen.push(s.status))
    start()
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('error'), { timeout: 5000 })
    unsub()
    // The first failures stay quiet: a weak mobile signal is not worth a red error.
    expect(seen.indexOf('offline')).toBeGreaterThan(-1)
    expect(seen.indexOf('offline')).toBeLessThan(seen.indexOf('error'))
    expect(getSyncStatus().error).toMatch(/could not reach the sync server/i)
    backend.online = true
    // The retry runs on the real backoff timer, so allow slow CI runners plenty of time.
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('idle'), { timeout: 12_000 })
    expect(getSyncStatus().error).toBeNull()
  }, 25_000)

  it('keeps retrying when the timer fires early by the clock', async () => {
    await adapter.signInAs('me@example.com')
    backend.online = false
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now)
    start()
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('error'), { timeout: 3000 })
  })

  it('reports offline and makes no calls while the browser is offline', async () => {
    await adapter.signInAs('me@example.com')
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const spy = vi.spyOn(adapter, 'getUser')
    const c = start()
    await c.syncNow()
    expect(getSyncStatus().status).toBe('offline')
    expect(spy).not.toHaveBeenCalled()
  })

  it('syncs again when the browser comes back online', async () => {
    await adapter.signInAs('me@example.com')
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    start()
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('offline'))
    await create('habits', habit)
    online.mockReturnValue(true)
    window.dispatchEvent(new Event('online'))
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('idle'))
    expect(backend.rows('user:me@example.com', 'habits')).toHaveLength(1)
  })

  it('goes back to signed-out when the user signs out', async () => {
    await adapter.signInAs('me@example.com')
    start()
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('idle'))
    await adapter.signOut()
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('signed-out'))
  })

  it('stops reacting to writes after stop()', async () => {
    await adapter.signInAs('me@example.com')
    const c = start()
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('idle'))
    c.stop()
    await create('habits', habit)
    await new Promise((r) => setTimeout(r, 80))
    expect(backend.pushCalls).toBe(0)
  })

  it('pause() waits for the pass in flight and blocks new ones until resume()', async () => {
    await adapter.signInAs('me@example.com')
    let pulls = 0
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    const slow: SyncAdapter = {
      ...adapter,
      pull: async (t, since) => {
        pulls++
        if (pulls === 1) await gate
        return adapter.pull(t, since)
      },
    }
    const c = start(slow)
    await vi.waitFor(() => expect(pulls).toBe(1)) // a pass is now held open

    let paused = false
    const p = c.pause().then(() => (paused = true))
    await new Promise((r) => setTimeout(r, 30))
    expect(paused).toBe(false) // still waiting on the in-flight pass
    release()
    await p
    expect(paused).toBe(true)

    const before = pulls
    await create('habits', habit) // would normally schedule a push
    await c.syncNow() // manual syncs are blocked too
    await new Promise((r) => setTimeout(r, 80))
    expect(pulls).toBe(before)
    expect(backend.pushCalls).toBe(0)

    c.resume()
    await vi.waitFor(() => expect(backend.rows('user:me@example.com', 'habits')).toHaveLength(1))
  })

  it('shows a server-side failure as an error straight away', async () => {
    await adapter.signInAs('me@example.com')
    await create('habits', habit)
    vi.spyOn(adapter, 'push').mockRejectedValue(new Error('permission denied for table habits'))
    start()
    await vi.waitFor(() => expect(getSyncStatus().status).toBe('error'), { timeout: 5000 })
    expect(getSyncStatus().error).toMatch(/permission denied/)
  })
})

describe('isNetworkError', () => {
  it('spots failed requests from each browser engine', () => {
    for (const m of [
      'Failed to fetch',
      'TypeError: Failed to fetch',
      'Load failed',
      'NetworkError when attempting to fetch resource.',
      'Network request failed',
      'fetch failed',
    ])
      expect(isNetworkError(new Error(m))).toBe(true)
    expect(isNetworkError({ message: 'TypeError: Failed to fetch' })).toBe(true)
  })
  it('leaves server and auth errors alone', () => {
    for (const m of ['JWT expired', 'new row violates check constraint', 'Not signed in'])
      expect(isNetworkError(new Error(m))).toBe(false)
  })
})
