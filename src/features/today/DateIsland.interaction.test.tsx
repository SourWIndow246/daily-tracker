import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as haptics from '@/core/haptics'
import { DateIsland } from './DateIsland'

vi.mock('@/core/haptics', () => ({ select: vi.fn(), tap: vi.fn() }))

const now = (h: number, m = 0) => new Date(2026, 10, 20, h, m, 0)
const NAME = /sky preview/i

function island() {
  const el = screen.getByTestId('date-island')
  el.getBoundingClientRect = () =>
    ({ width: 360, height: 168, left: 0, top: 0, right: 360, bottom: 168, x: 0, y: 0 }) as DOMRect
  return el
}
const down = (el: Element, x: number, y = 80) =>
  fireEvent.pointerDown(el, { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y })
const move = (el: Element, x: number, y = 80) =>
  fireEvent.pointerMove(el, { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y })
const up = (el: Element, x: number, y = 80) =>
  fireEvent.pointerUp(el, { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y })

beforeEach(() => vi.clearAllMocks())

describe('DateIsland sky preview', () => {
  it('is a labelled, focusable slider showing the current time', () => {
    render(<DateIsland date="2026-11-20" isToday now={now(18, 40)} />)
    const slider = screen.getByRole('slider', { name: NAME })
    expect(slider).toHaveAttribute('tabindex', '0')
    expect(slider).toHaveAttribute('aria-valuetext', '6:40 pm')
    expect(slider).toHaveAttribute('aria-valuenow', String(18 * 60 + 40))
  })

  it('steps 30 minutes with the arrow keys and restyles the sky', async () => {
    const user = userEvent.setup()
    render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    const slider = screen.getByRole('slider', { name: NAME })
    expect(screen.getByTestId('date-island')).toHaveAttribute('data-phase', 'day')
    slider.focus()
    await user.keyboard('{ArrowRight}')
    expect(slider).toHaveAttribute('aria-valuetext', '12:30 pm')
    expect(screen.getByTestId('island-time')).toHaveAttribute('data-visible', 'true')
    await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}')
    expect(slider).toHaveAttribute('aria-valuetext', '11:00 am')
    for (let i = 0; i < 24; i++) await user.keyboard('{ArrowRight}')
    expect(screen.getByTestId('date-island')).toHaveAttribute('data-phase', 'night')
    expect(haptics.select).toHaveBeenCalled()
  })

  it('returns to now on Escape and on blur', async () => {
    const user = userEvent.setup()
    render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    const slider = screen.getByRole('slider', { name: NAME })
    slider.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(slider).toHaveAttribute('aria-valuetext', '1:00 pm')
    await user.keyboard('{Escape}')
    expect(slider).toHaveAttribute('aria-valuetext', '12:00 pm')
    expect(screen.getByTestId('island-time')).toHaveAttribute('data-visible', 'false')
    await user.keyboard('{ArrowLeft}')
    expect(slider).toHaveAttribute('aria-valuetext', '11:30 am')
    await user.tab()
    expect(slider).toHaveAttribute('aria-valuetext', '12:00 pm')
  })

  it('scrubs with a horizontal drag and returns to now on release', () => {
    render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    const el = island()
    down(el, 100)
    move(el, 130) // past the slop: the scrub starts here
    move(el, 130 + 90) // a quarter of the island = 3 hours later
    expect(screen.getByRole('slider', { name: NAME })).toHaveAttribute('aria-valuetext', '3:00 pm')
    expect(screen.getByTestId('island-time')).toHaveTextContent('3:00 pm')
    expect(el).toHaveAttribute('data-scrubbing', 'true')
    up(el, 220)
    expect(el).toHaveAttribute('data-scrubbing', 'false')
    expect(screen.getByRole('slider', { name: NAME })).toHaveAttribute('aria-valuetext', '12:00 pm')
  })

  it('treats a mostly vertical move as page scroll, not a scrub', () => {
    render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    const el = island()
    down(el, 100, 20)
    move(el, 110, 60)
    move(el, 200, 62)
    up(el, 200, 62)
    expect(screen.getByRole('slider', { name: NAME })).toHaveAttribute('aria-valuetext', '12:00 pm')
  })

  it('does not hand a scrub to the page, so it can never also change the day', () => {
    const pageDown = vi.fn()
    const pageUp = vi.fn()
    render(
      <div onPointerDown={pageDown} onPointerUp={pageUp}>
        <DateIsland date="2026-11-20" isToday now={now(12)} />
      </div>,
    )
    const el = island()
    down(el, 100)
    move(el, 140)
    move(el, 300)
    up(el, 300)
    expect(pageDown).not.toHaveBeenCalled()
    expect(pageUp).not.toHaveBeenCalled()
  })

  it('marks itself as a surface the page swipe should ignore', () => {
    render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    expect(screen.getByTestId('date-island')).toHaveAttribute('data-swipe-ignore')
  })
})

describe('DateIsland tap', () => {
  it('pulses the sun on a tap, once per tap, with a light haptic', () => {
    const { container } = render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    const el = island()
    expect(container.querySelector('.island-pulse')).toBeNull()
    down(el, 200)
    up(el, 201)
    expect(container.querySelectorAll('.island-pulse')).toHaveLength(1)
    expect(haptics.tap).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('slider', { name: NAME })).toHaveAttribute('aria-valuetext', '12:00 pm')
  })

  it('wobbles the moon at night', () => {
    const { container } = render(<DateIsland date="2026-11-20" isToday now={now(23)} />)
    // Night is dark already: the evening light of dark mode is off.
    expect(
      container.querySelector<HTMLElement>('.date-island-dim')?.style.getPropertyValue('--night'),
    ).toBe('1')
    const el = island()
    down(el, 200)
    up(el, 200)
    expect(container.querySelector('.island-wobble')).not.toBeNull()
    expect(container.querySelector('.island-pulse')).toBeNull()
  })

  it('does not count a scrub as a tap', () => {
    const { container } = render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    const el = island()
    down(el, 100)
    move(el, 150)
    move(el, 200)
    up(el, 200)
    expect(container.querySelector('.island-pulse')).toBeNull()
    expect(haptics.tap).not.toHaveBeenCalled()
  })
})
