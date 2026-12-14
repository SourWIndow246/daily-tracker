import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { getSyncStatus } from '../syncStatus'
import { createMemoryBackend } from './memoryAdapter'
import {
  deleteCloudData,
  pauseSync,
  resumeSync,
  signOut,
  signInWithGoogle,
  startSync,
  syncNow,
  useSyncSession,
} from './index'

let stop: (() => void) | null = null
afterEach(() => {
  stop?.()
  stop = null
})

describe('startSync / useSyncSession', () => {
  it('is local-only without an adapter', async () => {
    stop = startSync(null)
    const { result } = renderHook(() => useSyncSession())
    expect(result.current).toMatchObject({ configured: false, user: null })
    expect(getSyncStatus().status).toBe('signed-out')
    await expect(signInWithGoogle()).rejects.toThrow(/not set up/i)
    await expect(syncNow()).resolves.toBeUndefined()
  })

  it('tracks the signed-in user and lets the page sign in and out', async () => {
    const backend = createMemoryBackend()
    stop = startSync(backend.device())
    const { result } = renderHook(() => useSyncSession())
    expect(result.current.configured).toBe(true)
    expect(result.current.user).toBeNull()

    await act(() => signInWithGoogle())
    expect(result.current.user).toEqual({ id: 'user:google', email: 'alex@example.com' })

    await act(() => signOut())
    expect(result.current.user).toBeNull()
  })

  it('keeps a sign-in that happens while the first session read is still pending', async () => {
    const backend = createMemoryBackend()
    const device = backend.device()
    stop = startSync(device)
    await device.signInAs('me@example.com') // fires before the initial getUser() has resolved
    await new Promise((r) => setTimeout(r, 0))
    const { result } = renderHook(() => useSyncSession())
    expect(result.current.user?.email).toBe('me@example.com')
  })

  it('deletes the cloud copy through the adapter', async () => {
    const backend = createMemoryBackend()
    const device = backend.device()
    stop = startSync(device)
    await device.signInAs('me@example.com')
    await device.push('habits', [
      {
        id: '0190a1a0-0000-7000-8000-000000000001',
        userId: 'user:me@example.com',
        createdAt: 1,
        updatedAt: 1,
        deletedAt: null,
        dirty: 1,
        name: 'x',
        icon: 'y',
        color: 'teal',
        schedule: { kind: 'daily' },
        archived: false,
        order: 0,
      },
    ])
    expect(backend.rows('user:me@example.com', 'habits')).toHaveLength(1)
    await deleteCloudData()
    expect(backend.rows('user:me@example.com', 'habits')).toHaveLength(0)
  })

  it('can be started twice (React StrictMode) without leaking the first run', () => {
    const backend = createMemoryBackend()
    const first = startSync(backend.device())
    const second = startSync(backend.device())
    first() // the stale cleanup must not tear down the newer run
    const { result } = renderHook(() => useSyncSession())
    expect(result.current.configured).toBe(true)
    stop = second
  })

  it('pauseSync/resumeSync are safe no-ops when sync is not configured', async () => {
    stop = startSync(null)
    await expect(pauseSync()).resolves.toBeUndefined()
    expect(() => resumeSync()).not.toThrow()
  })

  it('pauseSync holds back syncNow until resumeSync', async () => {
    const backend = createMemoryBackend()
    const device = backend.device()
    await device.signInAs('me@example.com')
    let pulls = 0
    const counting = {
      ...device,
      pull: (t: Parameters<typeof device.pull>[0], since: number) => {
        pulls++
        return device.pull(t, since)
      },
    }
    stop = startSync(counting)
    await new Promise((r) => setTimeout(r, 20))
    await pauseSync()
    const before = pulls
    await syncNow()
    expect(pulls).toBe(before)
    resumeSync()
    await syncNow()
    expect(pulls).toBeGreaterThan(before)
  })
})
