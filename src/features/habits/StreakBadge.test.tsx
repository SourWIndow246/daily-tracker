import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { StreakBadge } from './StreakBadge'
import { milestoneReached, resetStreakCelebrations } from './streakMilestone'

const mocks = vi.hoisted(() => ({ toast: vi.fn(), success: vi.fn() }))
vi.mock('@/ui/Toast', () => ({ useToast: () => ({ toast: mocks.toast, dismiss: vi.fn() }) }))
vi.mock('@/core/haptics', () => ({ success: mocks.success, tap: vi.fn() }))
vi.mock('./StreakMedal', () => ({ default: () => null }))

beforeEach(() => {
  resetStreakCelebrations()
  mocks.toast.mockClear()
  mocks.success.mockClear()
})

describe('milestoneReached', () => {
  it('fires only on a +1 step onto 7, 30, 100 or 365', () => {
    expect(milestoneReached(6, 7)).toBe(7)
    expect(milestoneReached(29, 30)).toBe(30)
    expect(milestoneReached(99, 100)).toBe(100)
    expect(milestoneReached(364, 365)).toBe(365)
  })
  it('ignores other steps, jumps and drops', () => {
    expect(milestoneReached(0, 7)).toBeNull()
    expect(milestoneReached(7, 8)).toBeNull()
    expect(milestoneReached(7, 6)).toBeNull()
    expect(milestoneReached(7, 7)).toBeNull()
    expect(milestoneReached(5, 6)).toBeNull()
  })
})

describe('StreakBadge celebration', () => {
  it('does not celebrate on mount, even at a milestone', () => {
    mocks.toast.mockClear()
    mocks.success.mockClear()
    render(<StreakBadge streak={7} unit="day" />)
    expect(mocks.toast).not.toHaveBeenCalled()
    expect(mocks.success).not.toHaveBeenCalled()
  })

  it('toasts and fires a haptic when a tap raises the streak onto a milestone', () => {
    mocks.toast.mockClear()
    mocks.success.mockClear()
    const { rerender } = render(<StreakBadge streak={6} unit="day" />)
    rerender(<StreakBadge streak={7} unit="day" />)
    expect(mocks.toast).toHaveBeenCalledWith({ message: '7-day streak', tone: 'success' })
    expect(mocks.success).toHaveBeenCalledTimes(1)
    rerender(<StreakBadge streak={8} unit="day" />)
    expect(mocks.toast).toHaveBeenCalledTimes(1)
  })

  it('stays quiet on a remount and renders nothing for zero', () => {
    mocks.toast.mockClear()
    const { unmount } = render(<StreakBadge streak={6} unit="week" />)
    unmount()
    render(<StreakBadge streak={7} unit="week" />)
    expect(mocks.toast).not.toHaveBeenCalled()
    const { container } = render(<StreakBadge streak={0} unit="day" />)
    expect(container).toBeEmptyDOMElement()
    expect(screen.getAllByText('7 week streak').length).toBeGreaterThan(0)
  })
})

describe('StreakBadge celebration guards', () => {
  const badge = (streak: number, date: string, isToday = true) => (
    <StreakBadge streak={streak} unit="day" habitId="h1" date={date} isToday={isToday} />
  )

  it('does not celebrate when switching to a day whose streak is a milestone', () => {
    const { rerender } = render(badge(6, '2026-12-14'))
    rerender(badge(7, '2026-12-15'))
    expect(mocks.toast).not.toHaveBeenCalled()
    rerender(badge(6, '2026-12-14'))
    rerender(badge(7, '2026-12-15'))
    expect(mocks.toast).not.toHaveBeenCalled()
  })

  it('does not celebrate on a day that is not today', () => {
    const { rerender } = render(badge(6, '2026-12-10', false))
    rerender(badge(7, '2026-12-10', false))
    expect(mocks.toast).not.toHaveBeenCalled()
  })

  it('celebrates once per day: untick and re-tick stays quiet', () => {
    const { rerender } = render(badge(6, '2026-12-15'))
    rerender(badge(7, '2026-12-15'))
    expect(mocks.toast).toHaveBeenCalledTimes(1)
    rerender(badge(6, '2026-12-15'))
    rerender(badge(7, '2026-12-15'))
    expect(mocks.toast).toHaveBeenCalledTimes(1)
    expect(mocks.success).toHaveBeenCalledTimes(1)
  })

  it('does not re-toast when the streak drops to zero and comes back', () => {
    const { rerender } = render(badge(6, '2026-12-15'))
    rerender(badge(7, '2026-12-15'))
    rerender(badge(0, '2026-12-15'))
    rerender(badge(1, '2026-12-15'))
    expect(mocks.toast).toHaveBeenCalledTimes(1)
  })
})
