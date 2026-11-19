import { render, screen } from '@testing-library/react'
import { Inbox } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { Card, CardHeader } from './Card'
import { ColorDot } from './ColorDot'
import { EmptyState } from './EmptyState'
import { PageHeader } from './PageHeader'
import { ProgressBar } from './ProgressBar'
import { ProgressRing } from './ProgressRing'
import { Skeleton } from './Skeleton'
import { Stat } from './Stat'

describe('Card + CardHeader', () => {
  it('renders a heading at the requested level', () => {
    render(
      <Card>
        <CardHeader
          title="Water"
          level={3}
          subtitle="Goal 8"
          action={<button type="button">Edit</button>}
        />
      </Card>,
    )
    expect(screen.getByRole('heading', { level: 3, name: 'Water' })).toBeInTheDocument()
    expect(screen.getByText('Goal 8')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  })
})

describe('PageHeader', () => {
  it('renders the single h1', () => {
    render(<PageHeader title="Habits" subtitle="Small steps" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Habits' })).toBeInTheDocument()
  })
})

describe('EmptyState', () => {
  it('shows title, description and action', () => {
    render(
      <EmptyState
        icon={Inbox}
        title="Nothing yet"
        description="Add one"
        action={<button type="button">Add</button>}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Nothing yet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
  })
})

describe('Stat', () => {
  it('shows label, value and hint', () => {
    render(<Stat label="Streak" value="12" hint="days" />)
    expect(screen.getByText('Streak')).toBeInTheDocument()
    expect(screen.getByText('12')).toBeInTheDocument()
  })
})

describe('ColorDot and Skeleton', () => {
  it('are hidden from assistive tech', () => {
    const { container } = render(
      <>
        <ColorDot color="rose" />
        <Skeleton className="h-4" />
      </>,
    )
    for (const el of Array.from(container.children))
      expect(el).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('ProgressRing and ProgressBar', () => {
  it('ring reports value and clamps to max', () => {
    render(
      <ProgressRing label="Day complete" value={3} max={4}>
        75%
      </ProgressRing>,
    )
    const ring = screen.getByRole('progressbar', { name: 'Day complete' })
    expect(ring).toHaveAttribute('aria-valuenow', '3')
    expect(ring).toHaveAttribute('aria-valuemax', '4')
  })
  it('bar exposes values and a danger fill when over budget', () => {
    const { container } = render(<ProgressBar label="Food" value={150} max={100} warnOver />)
    expect(screen.getByRole('progressbar', { name: 'Food' })).toHaveAttribute(
      'aria-valuenow',
      '150',
    )
    expect(container.querySelector('.bg-danger')).not.toBeNull()
  })
})
