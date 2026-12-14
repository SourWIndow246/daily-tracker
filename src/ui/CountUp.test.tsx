import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const animateSpy = vi.hoisted(() => vi.fn())

vi.mock('./motionTokens', async (orig) => ({
  ...(await orig<typeof import('./motionTokens')>()),
  CAN_ANIMATE: true,
}))
vi.mock('motion/react', async (orig) => ({
  ...(await orig<typeof import('motion/react')>()),
  useReducedMotion: () => false,
  animate: animateSpy,
}))

import { CountUp } from './CountUp'

beforeEach(() => {
  animateSpy.mockReset()
  animateSpy.mockReturnValue({ stop: () => undefined })
})

describe('CountUp', () => {
  it('shows the final value on mount without animating', () => {
    const { container } = render(<CountUp value={42} />)
    expect(container).toHaveTextContent('42')
    expect(animateSpy).not.toHaveBeenCalled()
  })

  it('animates later changes from the old value over 0.4s', () => {
    const { rerender } = render(<CountUp value={10} />)
    rerender(<CountUp value={20} />)
    expect(animateSpy).toHaveBeenCalledTimes(1)
    expect(animateSpy.mock.calls[0]?.[0]).toBe(10)
    expect(animateSpy.mock.calls[0]?.[1]).toBe(20)
    expect(animateSpy.mock.calls[0]?.[2]).toMatchObject({ duration: 0.4 })
  })

  it('counts up from 0 on mount only with animateMount', () => {
    render(<CountUp animateMount value={42} />)
    expect(animateSpy).toHaveBeenCalledTimes(1)
    expect(animateSpy.mock.calls[0]?.[0]).toBe(0)
    expect(animateSpy.mock.calls[0]?.[2]).toMatchObject({ duration: 0.7 })
  })
})
