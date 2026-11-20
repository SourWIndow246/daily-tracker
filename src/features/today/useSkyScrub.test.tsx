import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as haptics from '@/core/haptics'
import { useSkyScrub } from './useSkyScrub'

vi.mock('@/core/haptics', () => ({ select: vi.fn(), tap: vi.fn() }))

const NOON = 12 * 60

beforeEach(() => vi.mocked(haptics.select).mockClear())

describe('useSkyScrub', () => {
  it('starts on the real time', () => {
    const { result } = renderHook(() => useSkyScrub(NOON, false))
    expect(result.current.preview).toBeNull()
    expect(result.current.held).toBe(false)
  })

  it('steps 30 minutes from now, then from the previewed minute', () => {
    const { result } = renderHook(() => useSkyScrub(NOON, false))
    act(() => result.current.step(1))
    expect(result.current.preview).toBe(NOON + 30)
    expect(result.current.held).toBe(true)
    act(() => result.current.step(-1))
    act(() => result.current.step(-1))
    expect(result.current.preview).toBe(NOON - 30)
  })

  it('wraps past midnight', () => {
    const { result } = renderHook(() => useSkyScrub(10, false))
    act(() => result.current.step(-1))
    expect(result.current.preview).toBe(1420)
  })

  it('ticks a haptic only when a palette boundary is crossed', () => {
    const { result } = renderHook(() => useSkyScrub(16 * 60 + 40, false))
    act(() => result.current.step(-1)) // 16:10, same palette
    expect(haptics.select).not.toHaveBeenCalled()
    act(() => result.current.step(1))
    act(() => result.current.step(1)) // 17:10, across the day/dusk boundary
    expect(haptics.select).toHaveBeenCalledTimes(1)
  })

  it('snaps back to now on release when not animated', () => {
    const { result } = renderHook(() => useSkyScrub(NOON, false))
    act(() => result.current.step(1))
    act(() => result.current.release())
    expect(result.current.preview).toBeNull()
    expect(result.current.held).toBe(false)
  })

  it('springs back to now through the minutes in between when animated', async () => {
    const { result } = renderHook(() => useSkyScrub(NOON, true))
    act(() => {
      result.current.grab()
      result.current.scrubTo(NOON + 300)
    })
    expect(result.current.preview).toBe(NOON + 300)
    act(() => result.current.release())
    expect(result.current.held).toBe(false)
    await waitFor(() => expect(result.current.preview).toBeNull(), { timeout: 3000 })
  })

  it('can be grabbed again mid spring-back and carries on from where it was', async () => {
    const { result } = renderHook(() => useSkyScrub(NOON, true))
    act(() => {
      result.current.grab()
      result.current.scrubTo(NOON + 300)
    })
    act(() => result.current.release())
    await waitFor(() => expect(result.current.preview).toBeLessThan(NOON + 300))
    let start = 0
    act(() => {
      start = result.current.grab()
    })
    expect(start).toBeLessThan(NOON + 300)
    expect(start).toBeGreaterThanOrEqual(NOON)
    await new Promise((r) => setTimeout(r, 300))
    expect(result.current.preview).not.toBeNull() // the spring stopped, we are holding it
    expect(result.current.held).toBe(true)
  })
})
