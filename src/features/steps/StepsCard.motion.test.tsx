import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { todayKey } from '@/core/dates'
import { StepsCard } from './StepsCard'
import { resetStepsCardIntro } from './steps.intro'

const mocks = vi.hoisted(() => ({ animate: vi.fn(), stop: vi.fn() }))

vi.mock('motion/react', async (orig) => ({
  ...(await orig<typeof import('motion/react')>()),
  animate: mocks.animate,
  useReducedMotion: () => false,
}))
vi.mock('@/ui/motionTokens', async (orig) => ({
  ...(await orig<typeof import('@/ui/motionTokens')>()),
  CAN_ANIMATE: true,
}))
vi.mock('@/ui/Burst', () => ({ Burst: () => <i data-testid="burst" /> }))
vi.mock('@/ui/CountUp', () => ({ CountUp: ({ value }: { value: number }) => <>{value}</> }))

beforeEach(() => {
  resetStepsCardIntro()
  mocks.animate.mockReset()
  mocks.stop.mockReset()
  mocks.animate.mockReturnValue({ stop: mocks.stop, then: vi.fn() })
})

const today = todayKey()

describe('StepsCard goal burst', () => {
  it('bursts when today crosses the goal while mounted', () => {
    const { rerender } = render(<StepsCard steps={9990} goal={10000} date={today} />)
    expect(screen.queryByTestId('burst')).toBeNull()
    rerender(<StepsCard steps={10010} goal={10000} date={today} />)
    expect(screen.getByTestId('burst')).toBeInTheDocument()
  })

  it('does not burst when the selected day changes to one over the goal', () => {
    const { rerender } = render(<StepsCard steps={9990} goal={10000} date="2026-01-01" />)
    rerender(<StepsCard steps={12000} goal={10000} date={today} />)
    expect(screen.queryByTestId('burst')).toBeNull()
    expect(mocks.animate).not.toHaveBeenCalled()
  })

  it('does not burst for a past day even when its count crosses the goal', () => {
    const { rerender } = render(<StepsCard steps={9990} goal={10000} date="2026-01-01" />)
    rerender(<StepsCard steps={10010} goal={10000} date="2026-01-01" />)
    expect(screen.queryByTestId('burst')).toBeNull()
  })

  it('pops the ring with one keyframed animation and resets the scale on cleanup', () => {
    const { rerender, unmount } = render(<StepsCard steps={9990} goal={10000} date={today} />)
    rerender(<StepsCard steps={10010} goal={10000} date={today} />)
    expect(mocks.animate).toHaveBeenCalledTimes(1)
    expect(mocks.animate.mock.calls[0]?.[1]).toEqual({ scale: [1, 1.1, 1] })
    unmount()
    expect(mocks.stop).toHaveBeenCalledTimes(1)
    expect(mocks.animate).toHaveBeenLastCalledWith(
      expect.anything(),
      { scale: 1 },
      expect.objectContaining({ duration: 0 }),
    )
  })
})
