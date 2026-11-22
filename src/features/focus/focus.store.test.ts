import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FOCUS_STORAGE_KEY, MIN_MS, remainingMs } from './focus.timer'
import { focusStore, getTimer } from './focus.store'

const T0 = 1_700_000_000_000
const min = (n: number): number => n * MIN_MS

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(T0)
  localStorage.clear()
  focusStore.reload()
})
afterEach(() => {
  focusStore.clear()
  vi.useRealTimers()
})

describe('focus store', () => {
  it('persists the running timer so a reload resumes it', () => {
    focusStore.start({ minutes: 25, taskId: 't1', title: 'Write report' })
    expect(localStorage.getItem(FOCUS_STORAGE_KEY)).toContain('Write report')
    vi.setSystemTime(T0 + min(10))
    focusStore.reload() // the app was killed and reopened
    const t = getTimer()
    expect(t?.taskId).toBe('t1')
    expect(t && remainingMs(t, Date.now())).toBe(min(15))
  })

  it('survives a background gap with no ticks: pause, +5 and stop use the clock', () => {
    focusStore.start({ minutes: 25, taskId: 't1' })
    vi.setSystemTime(T0 + min(8) + 20_000)
    focusStore.pause()
    focusStore.addFive()
    const draft = focusStore.stop()
    expect(draft).toEqual({ startedAt: T0, minutes: 8, taskId: 't1' })
    expect(getTimer()).toBeNull()
    expect(localStorage.getItem(FOCUS_STORAGE_KEY)).toBeNull()
  })

  it('settle logs the whole session once it has ended, even if the app was away', () => {
    focusStore.start({ minutes: 25, taskId: 't1', title: 'A' })
    vi.setSystemTime(T0 + min(24))
    expect(focusStore.settle()).toBeNull()
    vi.setSystemTime(T0 + min(60))
    const done = focusStore.settle()
    expect(done?.draft).toEqual({ startedAt: T0, minutes: 25, taskId: 't1' })
    expect(focusStore.settle()).toBeNull() // only once
    expect(getTimer()).toBeNull()
  })

  it('a break settles without a session', () => {
    focusStore.start({ minutes: 25, taskId: 't1' })
    vi.setSystemTime(T0 + min(25))
    const first = focusStore.settle()
    expect(first).not.toBeNull()
    if (first) focusStore.startBreak(first.timer, 5)
    vi.setSystemTime(T0 + min(31))
    const br = focusStore.settle()
    expect(br?.timer.phase).toBe('break')
    expect(br?.draft).toBeNull()
  })

  it('ignores corrupt stored data', () => {
    localStorage.setItem(FOCUS_STORAGE_KEY, '{"phase":"focus"')
    focusStore.reload()
    expect(getTimer()).toBeNull()
  })
})
