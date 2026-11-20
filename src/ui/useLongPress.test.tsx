import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LONG_PRESS_MS, useLongPress } from './useLongPress'

function Probe({ onLong, onTap }: { onLong: () => void; onTap: () => void }) {
  const press = useLongPress(onLong)
  return (
    <button type="button" onClick={onTap} {...press}>
      hold me
    </button>
  )
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const down = (el: Element, x = 10, y = 10) =>
  fireEvent.pointerDown(el, { pointerType: 'touch', clientX: x, clientY: y, button: 0 })

describe('useLongPress', () => {
  it('fires after 450ms of holding and swallows the click that follows', () => {
    const onLong = vi.fn()
    const onTap = vi.fn()
    render(<Probe onLong={onLong} onTap={onTap} />)
    const el = screen.getByRole('button')
    down(el)
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS - 1))
    expect(onLong).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1))
    expect(onLong).toHaveBeenCalledTimes(1)
    fireEvent.pointerUp(el)
    fireEvent.click(el)
    expect(onTap).not.toHaveBeenCalled()
    // The next ordinary tap works again.
    down(el)
    fireEvent.pointerUp(el)
    fireEvent.click(el)
    expect(onTap).toHaveBeenCalledTimes(1)
  })

  it('a short tap is only a tap', () => {
    const onLong = vi.fn()
    const onTap = vi.fn()
    render(<Probe onLong={onLong} onTap={onTap} />)
    const el = screen.getByRole('button')
    down(el)
    act(() => void vi.advanceTimersByTime(200))
    fireEvent.pointerUp(el)
    fireEvent.click(el)
    act(() => void vi.advanceTimersByTime(1000))
    expect(onLong).not.toHaveBeenCalled()
    expect(onTap).toHaveBeenCalledTimes(1)
  })

  it('cancels when the finger moves more than 8px (scrolling)', () => {
    const onLong = vi.fn()
    render(<Probe onLong={onLong} onTap={() => {}} />)
    const el = screen.getByRole('button')
    down(el, 10, 10)
    fireEvent.pointerMove(el, { clientX: 10, clientY: 20 })
    act(() => void vi.advanceTimersByTime(1000))
    expect(onLong).not.toHaveBeenCalled()
  })

  it('tolerates small jitter of 8px or less', () => {
    const onLong = vi.fn()
    render(<Probe onLong={onLong} onTap={() => {}} />)
    const el = screen.getByRole('button')
    down(el, 10, 10)
    fireEvent.pointerMove(el, { clientX: 14, clientY: 16 })
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS))
    expect(onLong).toHaveBeenCalledTimes(1)
  })

  it('cancels on pointercancel (the browser took the gesture for scrolling)', () => {
    const onLong = vi.fn()
    render(<Probe onLong={onLong} onTap={() => {}} />)
    const el = screen.getByRole('button')
    down(el)
    fireEvent.pointerCancel(el)
    act(() => void vi.advanceTimersByTime(1000))
    expect(onLong).not.toHaveBeenCalled()
  })

  it('right-click opens at once, and a touch long-press does not open twice', () => {
    const onLong = vi.fn()
    render(<Probe onLong={onLong} onTap={() => {}} />)
    const el = screen.getByRole('button')
    fireEvent.contextMenu(el)
    expect(onLong).toHaveBeenCalledTimes(1)
    down(el)
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS))
    fireEvent.contextMenu(el) // Android fires this after a long-press
    expect(onLong).toHaveBeenCalledTimes(2)
  })
})
