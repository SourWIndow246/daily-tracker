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
