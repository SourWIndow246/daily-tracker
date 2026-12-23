import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { StepsWidget } from './StepsWidget'

const mocks = vi.hoisted(() => ({ row: undefined as unknown }))
vi.mock('@/core/repo', () => ({ useForDate: () => mocks.row }))
vi.mock('@/core/settings', () => ({ useSettings: () => ({ stepsGoal: 10000 }) }))
vi.mock('./StepsCard', () => ({ StepsCard: () => <p>steps card</p> }))

describe('StepsWidget', () => {
  it('shows the card for a row of the selected day', () => {
    mocks.row = { date: '2026-12-15', steps: 500 }
    render(<StepsWidget date="2026-12-15" />)
    expect(screen.getByText('steps card')).toBeInTheDocument()
  })
  it('shows nothing for a day without steps', () => {
    mocks.row = null
    const { container } = render(<StepsWidget date="2026-12-15" />)
    expect(container).toBeEmptyDOMElement()
  })
  it('treats the previous day row as still loading after a date switch', () => {
    mocks.row = { date: '2026-12-14', steps: 12000 }
    const { container } = render(<StepsWidget date="2026-12-15" />)
    expect(screen.queryByText('steps card')).toBeNull()
    expect(container).not.toBeEmptyDOMElement()
  })
})
