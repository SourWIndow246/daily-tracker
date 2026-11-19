import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Heatmap } from './Heatmap'

describe('Heatmap', () => {
  it('renders weeks x 7 cells and gives each real day a text alternative', () => {
    render(
      <Heatmap
        label="Habit completion"
        color="teal"
        max={4}
        weeks={2}
        endDate="2026-06-10"
        values={{ '2026-06-09': 4, '2026-06-10': 2 }}
      />,
    )
    const group = screen.getByRole('group', { name: 'Habit completion' })
    expect(group.children).toHaveLength(14)
    expect(screen.getByRole('img', { name: '2026-06-09: 4' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '2026-06-01: 0' })).toBeInTheDocument()
  })
  it('hides days after the end date from assistive tech', () => {
    render(<Heatmap label="h" color="sky" max={1} weeks={1} endDate="2026-06-10" values={{}} />)
    // week of Wed 2026-06-10 (Mon start) has Thu-Sun in the future
    expect(screen.getAllByRole('img')).toHaveLength(3)
  })
  it('makes cells buttons when onSelect is given', async () => {
    const onSelect = vi.fn()
    render(
      <Heatmap
        label="h"
        color="sky"
        max={1}
        weeks={1}
        endDate="2026-06-10"
        values={{}}
        onSelect={onSelect}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: '2026-06-08: 0' }))
    expect(onSelect).toHaveBeenCalledWith('2026-06-08')
  })
})

describe('Heatmap keyboard (roving focus)', () => {
  // 2026-11-19 is a Thursday; with Monday weeks and endDate on it, the grid ends that day.
  const setup = () => {
    const onSelect = vi.fn()
    render(
      <Heatmap
        values={{}}
        max={1}
        color="teal"
        label="Year"
        weeks={3}
        endDate="2026-11-19"
        weekStartsOn={1}
        onSelect={onSelect}
        describe={(d) => d}
      />,
    )
    return { onSelect, user: userEvent.setup() }
  }

  it('is a single tab stop that lands on the latest day', async () => {
    const { user } = setup()
    const cells = screen.getAllByRole('button')
    expect(cells.filter((c) => c.tabIndex === 0)).toHaveLength(1)
    await user.tab()
    expect(document.activeElement).toHaveAccessibleName('2026-11-19')
    await user.tab()
    expect(cells).not.toContain(document.activeElement) // a second Tab leaves the grid
  })

  it('moves by day with up/down, by week with left/right, clamps to real days, and Enter selects', async () => {
    const { user, onSelect } = setup()
    await user.tab()
    await user.keyboard('{ArrowUp}')
    expect(document.activeElement).toHaveAccessibleName('2026-11-18')
    await user.keyboard('{ArrowLeft}')
    expect(document.activeElement).toHaveAccessibleName('2026-11-11')
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(document.activeElement).toHaveAccessibleName('2026-11-18')
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(document.activeElement).toHaveAccessibleName('2026-11-19') // can't move into the future
    await user.keyboard('{Home}')
    expect(document.activeElement).toHaveAccessibleName('2026-11-02')
    await user.keyboard('{End}{Enter}')
    expect(onSelect).toHaveBeenLastCalledWith('2026-11-19')
  })
})
