import { act, renderHook, screen, render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/ui/Toast'
import {
  dayBecameComplete,
  resetDayCompleteMoments,
  useDayCompleteMoment,
} from './useDayCompleteMoment'

vi.mock('@/core/haptics', () => ({
  success: vi.fn(),
  tap: vi.fn(),
  select: vi.fn(),
  warning: vi.fn(),
}))

beforeEach(() => resetDayCompleteMoments())

const wrapper = ({ children }: { children: ReactNode }) => <ToastProvider>{children}</ToastProvider>

function Harness({ isToday, ratio }: { isToday: boolean; ratio: number }) {
  const celebrate = useDayCompleteMoment(isToday, ratio, 5)
  return <p>{celebrate ? 'celebrating' : 'calm'}</p>
}

describe('useDayCompleteMoment', () => {
  it('fires once when today goes from unfinished to finished', () => {
    const ui = (ratio: number) => (
      <ToastProvider>
        <Harness isToday ratio={ratio} />
      </ToastProvider>
    )
    const { rerender } = render(ui(0.8))
    expect(screen.getByText('calm')).toBeInTheDocument()
    rerender(ui(1))
    expect(screen.getByText('celebrating')).toBeInTheDocument()
    expect(screen.getByText('Day complete. Nicely done.')).toBeInTheDocument()
  })

  it('stays quiet when the day was already complete on load', () => {
    const { result } = renderHook(() => useDayCompleteMoment(true, 1, 5), { wrapper })
    expect(result.current).toBe(false)
  })

  it('stays quiet when switching back to an already finished today', () => {
    const { result, rerender } = renderHook(
      ({ isToday, ratio }) => useDayCompleteMoment(isToday, ratio, 5),
      { wrapper, initialProps: { isToday: false, ratio: 0.2 } },
    )
    act(() => rerender({ isToday: true, ratio: 1 }))
    expect(result.current).toBe(false)
  })

  it('never fires for a past day or when there is nothing to do', () => {
    const { result, rerender } = renderHook(
      ({ ratio, total }) => useDayCompleteMoment(false, ratio, total),
      { wrapper, initialProps: { ratio: 0.5, total: 5 } },
    )
    act(() => rerender({ ratio: 1, total: 5 }))
    expect(result.current).toBe(false)
  })
})

describe('useDayCompleteMoment across days', () => {
  type P = { isToday: boolean; ratio: number; date: string; settled: boolean }
  const setup = (initialProps: P) =>
    renderHook((p: P) => useDayCompleteMoment(p.isToday, p.ratio, 5, p.date, p.settled), {
      wrapper,
      initialProps,
    })

  it('stays quiet returning to an already finished today while the rows are still the old day', () => {
    const { result, rerender } = setup({
      isToday: false,
      ratio: 1,
      date: '2026-12-14',
      settled: true,
    })
    // First render after the switch: stale (unsettled), then the real rows arrive.
    rerender({ isToday: true, ratio: 0.2, date: '2026-12-15', settled: false })
    rerender({ isToday: true, ratio: 1, date: '2026-12-15', settled: true })
    expect(result.current).toBe(false)
  })

  it('stays quiet when only the date changed between a finished and an unfinished day', () => {
    const { result, rerender } = setup({
      isToday: true,
      ratio: 0.4,
      date: '2026-12-15',
      settled: true,
    })
    rerender({ isToday: true, ratio: 1, date: '2026-12-16', settled: true })
    expect(result.current).toBe(false)
  })

  it('does not stick on true when the day changes during the celebration', () => {
    vi.useFakeTimers()
    try {
      const { result, rerender } = setup({
        isToday: true,
        ratio: 0.4,
        date: '2026-12-15',
        settled: true,
      })
      rerender({ isToday: true, ratio: 1, date: '2026-12-15', settled: true })
      expect(result.current).toBe(true)
      rerender({ isToday: false, ratio: 1, date: '2026-12-14', settled: true })
      act(() => {
        vi.advanceTimersByTime(1300)
      })
      expect(result.current).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not fire again for the same day after untick and re-tick', () => {
    vi.useFakeTimers()
    try {
      const { result, rerender } = setup({
        isToday: true,
        ratio: 0.4,
        date: '2026-12-15',
        settled: true,
      })
      rerender({ isToday: true, ratio: 1, date: '2026-12-15', settled: true })
      act(() => {
        vi.advanceTimersByTime(1300)
      })
      rerender({ isToday: true, ratio: 0.8, date: '2026-12-15', settled: true })
      rerender({ isToday: true, ratio: 1, date: '2026-12-15', settled: true })
      expect(result.current).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('dayBecameComplete', () => {
  const s = (complete: boolean, isToday = true) => ({ complete, isToday })
  it('is true only for unfinished to finished on today', () => {
    expect(dayBecameComplete(s(false), s(true))).toBe(true)
  })
  it('is false on mount, when already complete, or when the day changed', () => {
    expect(dayBecameComplete(null, s(true))).toBe(false)
    expect(dayBecameComplete(s(true), s(true))).toBe(false)
    expect(dayBecameComplete(s(false, false), s(true))).toBe(false)
    expect(dayBecameComplete(s(false), s(true, false))).toBe(false)
    expect(dayBecameComplete({ ...s(false), date: 'a' }, { ...s(true), date: 'b' })).toBe(false)
    expect(dayBecameComplete({ ...s(false), date: 'a' }, { ...s(true), date: 'a' })).toBe(true)
  })
})
