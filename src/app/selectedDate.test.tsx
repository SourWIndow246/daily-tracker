import { renderHook, act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { todayKey } from '@/core/dates'
import { useSelectedDate } from './selectedDate'

function setup(initial: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[initial]}>{children}</MemoryRouter>
  )
  return renderHook(
    () => {
      const sel = useSelectedDate()
      const loc = useLocation()
      return { ...sel, search: loc.search }
    },
    { wrapper },
  )
}

describe('useSelectedDate midnight rollover', () => {
  afterEach(() => vi.useRealTimers())
  it('moves today forward at local midnight and on resume', () => {
    vi.useFakeTimers({ now: new Date(2026, 2, 10, 23, 59, 30), toFake: ['setTimeout', 'Date'] })
    const { result } = setup('/')
    expect(result.current.date).toBe('2026-03-10')
    act(() => void vi.advanceTimersByTime(60_000))
    expect(result.current.date).toBe('2026-03-11')
    // Resume after the clock moved on while timers were frozen.
    vi.setSystemTime(new Date(2026, 2, 12, 8, 0, 0))
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(result.current.date).toBe('2026-03-12')
  })
})

describe('useSelectedDate', () => {
  it('defaults to today', () => {
    const { result } = setup('/')
    expect(result.current.date).toBe(todayKey())
    expect(result.current.isToday).toBe(true)
  })
  it('reads a valid ?date=', () => {
    const { result } = setup('/?date=2026-01-02')
    expect(result.current.date).toBe('2026-01-02')
    expect(result.current.isToday).toBe(false)
  })
  it('ignores malformed or impossible dates', () => {
    expect(setup('/?date=nope').result.current.date).toBe(todayKey())
    expect(setup('/?date=2026-02-30').result.current.date).toBe(todayKey())
  })
  it('setDate writes ?date=, and removes it again for today', () => {
    const { result } = setup('/')
    act(() => result.current.setDate('2026-03-04'))
    expect(result.current.search).toBe('?date=2026-03-04')
    expect(result.current.date).toBe('2026-03-04')
    act(() => result.current.setDate(todayKey()))
    expect(result.current.search).toBe('')
  })
})
