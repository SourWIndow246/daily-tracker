import { render, screen } from '@testing-library/react'
import { useReducedMotion } from 'motion/react'
import { describe, expect, it, vi } from 'vitest'
import { DateIsland } from './DateIsland'

vi.mock('motion/react', async (orig) => ({
  ...(await orig<typeof import('motion/react')>()),
  useReducedMotion: vi.fn(() => false),
}))

const now = (h: number) => new Date(2026, 10, 20, h, 0, 0)

describe('DateIsland', () => {
  it('shows the selected day as weekday, month and day, and year', () => {
    render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    expect(screen.getByText('Friday')).toBeInTheDocument()
    expect(screen.getByText(/November 20|20 November/)).toBeInTheDocument()
    expect(screen.getByText('2026')).toBeInTheDocument()
    expect(screen.queryByText('Past day')).not.toBeInTheDocument()
  })

  it('does not add a heading of its own', () => {
    render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })

  it('marks a past day while the scene still follows the clock', () => {
    render(<DateIsland date="2026-11-18" isToday={false} now={now(22)} />)
    expect(screen.getByText('Wednesday')).toBeInTheDocument()
    expect(screen.getByText('Past day')).toBeInTheDocument()
    expect(screen.getByTestId('date-island')).toHaveAttribute('data-phase', 'night')
  })

  it('picks the scene from the device time', () => {
    const { rerender } = render(<DateIsland date="2026-11-20" isToday now={now(6)} />)
    expect(screen.getByTestId('date-island')).toHaveAttribute('data-phase', 'dawn')
    rerender(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    expect(screen.getByTestId('date-island')).toHaveAttribute('data-phase', 'day')
  })

  it('draws the illustration as a decorative, hidden svg', () => {
    const { container } = render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('focusable', 'false')
  })

  it('exposes reduced-motion and paused state as attributes for CSS', () => {
    const { rerender } = render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    const el = screen.getByTestId('date-island')
    expect(el).toHaveAttribute('data-reduce-motion')
    expect(el).toHaveAttribute('data-paused', 'false')
    rerender(<DateIsland date="2026-11-20" isToday now={now(12)} hidden />)
    expect(el).toHaveAttribute('data-paused', 'true')
  })

  it('honours prefers-reduced-motion', () => {
    vi.mocked(useReducedMotion).mockReturnValue(true)
    render(<DateIsland date="2026-11-20" isToday now={now(12)} />)
    expect(screen.getByTestId('date-island')).toHaveAttribute('data-reduce-motion', 'true')
  })
})
