import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProgressRing } from './ProgressRing'

describe('ProgressRing', () => {
  it('is a labelled progressbar', () => {
    render(<ProgressRing value={0.5} label="Water" />)
    expect(screen.getByRole('progressbar', { name: 'Water' })).toHaveAttribute(
      'aria-valuenow',
      '0.5',
    )
  })

  it('draws one track and one fill per segment', () => {
    const { container } = render(
      <ProgressRing value={0.4} label="Day" segments={[{ done: 1 }, { done: 0 }, { done: 0.5 }]} />,
    )
    expect(container.querySelectorAll('g')).toHaveLength(3)
    expect(container.querySelectorAll('circle')).toHaveLength(6)
  })

  it('can be decorative so a wrapping button owns the name', () => {
    render(<ProgressRing decorative value={1} label="Day" />)
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })
})

describe('ProgressRing mount animation', () => {
  const fill = (el: HTMLElement) =>
    Number(el.querySelector('circle[stroke-dasharray]')?.getAttribute('stroke-dashoffset'))
  const full = Math.PI * (96 - 8)

  it('draws the ring already filled by default', () => {
    const { container } = render(<ProgressRing decorative value={1} label="Day" />)
    expect(fill(container)).toBeCloseTo(0)
  })

  it('starts empty only with animateMount', () => {
    const { container } = render(<ProgressRing decorative animateMount value={1} label="Day" />)
    expect(fill(container)).toBeCloseTo(full * 1, 0)
  })
})
