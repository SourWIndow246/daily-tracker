import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Droplet } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { Card } from './Card'
import { Chip } from './Chip'
import { Crossfade } from './Crossfade'
import { DURATION, PRESS, STAGGER, EASE_IN } from './motionTokens'
import { Scale } from './Scale'
import { Sheet } from './Sheet'
import { Skeleton } from './Skeleton'
import { SummaryRow } from './SummaryRow'

describe('motion tokens', () => {
  it('exposes the shared vocabulary', () => {
    expect(DURATION.instant).toBeLessThan(DURATION.fast)
    expect(PRESS).toBeLessThan(1)
    expect(STAGGER).toBeGreaterThan(0)
    expect(EASE_IN).toHaveLength(4)
  })
})

describe('Scale', () => {
  it('has nothing selected when there is no value', () => {
    render(<Scale value={null} onChange={() => {}} label="Mood" />)
    for (const r of screen.getAllByRole('radio')) expect(r).toHaveAttribute('aria-checked', 'false')
  })
  it('selects on click', async () => {
    const onChange = vi.fn()
    render(<Scale value={null} onChange={onChange} label="Mood" />)
    await userEvent.click(screen.getByRole('radio', { name: '4' }))
    expect(onChange).toHaveBeenCalledWith(4)
  })
})

describe('Chip', () => {
  it('exposes pressed state and a 44px target by default', () => {
    render(
      <Chip selected onClick={() => {}}>
        Focus
      </Chip>,
    )
    const b = screen.getByRole('button', { name: 'Focus' })
    expect(b).toHaveAttribute('aria-pressed', 'true')
    expect(b.className).toContain('min-h-11')
  })
})

describe('Card collapsible', () => {
  it('toggles between summary and content', async () => {
    render(
      <Card collapsible defaultOpen={false} summary={<span>6 glasses</span>}>
        <p>full widget</p>
      </Card>,
    )
    expect(screen.getByText('6 glasses')).toBeInTheDocument()
    expect(screen.queryByText('full widget')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Expand' }))
    expect(screen.getByText('full widget')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Collapse' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Collapse' }))
    expect(screen.getByText('6 glasses')).toBeInTheDocument()
  })
  it('is controllable and leaves plain cards untouched', async () => {
    const onOpenChange = vi.fn()
    const { rerender } = render(
      <Card collapsible open={false} onOpenChange={onOpenChange} summary="s">
        body
      </Card>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Expand' }))
    expect(onOpenChange).toHaveBeenCalledWith(true)
    rerender(<Card>plain</Card>)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('SummaryRow', () => {
  it('shows label, value and action', async () => {
    const onClick = vi.fn()
    render(
      <SummaryRow
        icon={Droplet}
        label="Water"
        value="6 of 8"
        onClick={onClick}
        action={<i>act</i>}
      />,
    )
    expect(screen.getByText('6 of 8')).toBeInTheDocument()
    expect(screen.getByText('act')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Water/ }))
    expect(onClick).toHaveBeenCalled()
  })
})

describe('Crossfade', () => {
  it('swaps skeleton for content', () => {
    const { rerender } = render(
      <Crossfade loading skeleton={<Skeleton className="h-4" />}>
        <p>loaded</p>
      </Crossfade>,
    )
    expect(screen.queryByText('loaded')).toBeNull()
    rerender(
      <Crossfade loading={false} skeleton={<Skeleton className="h-4" />}>
        <p>loaded</p>
      </Crossfade>,
    )
    expect(screen.getByText('loaded')).toBeInTheDocument()
  })
})

describe('Sheet origin', () => {
  it('accepts an origin without breaking rendering', () => {
    render(
      <Sheet open onOpenChange={() => {}} title="Add" origin={{ x: 10, y: 20 }}>
        <p>body</p>
      </Sheet>,
    )
    expect(
      screen.getByRole('dialog', { name: 'Add' }).style.getPropertyValue('--sheet-origin'),
    ).toBe('10px 20px')
  })
})
