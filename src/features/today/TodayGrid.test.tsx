import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TodayGrid, type TodayWidget } from './TodayGrid'

const W = (name: string): TodayWidget['Component'] => {
  const C = ({ date }: { date: string }) => <p>{`${name} ${date}`}</p>
  return C
}

describe('TodayGrid', () => {
  it('renders each widget with the date in the order given', () => {
    const widgets: TodayWidget[] = [
      { id: 'a', order: 1, size: 'sm', Component: W('Alpha') },
      { id: 'b', order: 2, size: 'lg', Component: W('Beta') },
    ]
    render(<TodayGrid widgets={widgets} date="2026-03-04" />)
    const items = screen.getAllByRole('listitem')
    expect(items.map((i) => i.textContent)).toEqual(['Alpha 2026-03-04', 'Beta 2026-03-04'])
  })

  it('lets lg widgets span two columns', () => {
    render(
      <TodayGrid
        widgets={[
          { id: 'a', order: 1, size: 'sm', Component: W('Alpha') },
          { id: 'b', order: 2, size: 'lg', Component: W('Beta') },
        ]}
        date="2026-03-04"
      />,
    )
    const [a, b] = screen.getAllByRole('listitem')
    expect(a?.className).not.toMatch(/col-span-2/)
    expect(b?.className).toMatch(/lg:col-span-2/)
  })

  it('renders nothing when there are no widgets', () => {
    const { container } = render(<TodayGrid widgets={[]} date="2026-03-04" />)
    expect(container.querySelector('li')).toBeNull()
  })
})
