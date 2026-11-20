import { act, renderHook, screen, render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/ui/Toast'
import { useDayCompleteMoment } from './useDayCompleteMoment'

vi.mock('@/core/haptics', () => ({
  success: vi.fn(),
  tap: vi.fn(),
  select: vi.fn(),
  warning: vi.fn(),
}))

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
