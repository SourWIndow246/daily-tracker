import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TodayGrid, type TodayWidget } from './TodayGrid'

const W = (name: string): TodayWidget['Component'] => {
  const C = ({ date }: { date: string }) => <p>{`${name} ${date}`}</p>
  return C
}
const widgets: TodayWidget[] = [
  { id: 'journal-today', order: 60, size: 'md', Component: W('Journal') },
  { id: 'habits', order: 10, size: 'lg', Component: W('Habits') },
  { id: 'health-mood', order: 20, size: 'md', Component: W('Mood') },
]

describe('TodayGrid', () => {
  it('lists the cards in the given order as one flat list, each with an anchor', () => {
    render(<TodayGrid widgets={widgets} date="2026-03-04" />)
    const items = screen.getAllByRole('listitem')
    expect(items.map((li) => li.id)).toEqual([
      'card-journal-today',
      'card-habits',
      'card-health-mood',
    ])
    expect(within(items[1] as HTMLElement).getByText('Habits 2026-03-04')).toBeInTheDocument()
  })

  it('has no loud band headings or regions', () => {
    render(<TodayGrid widgets={widgets} date="2026-03-04" />)
    expect(screen.queryAllByRole('heading')).toHaveLength(0)
    expect(screen.queryAllByRole('region')).toHaveLength(0)
  })

  it('shows replacement content in place of a card', () => {
    render(<TodayGrid widgets={widgets} date="2026-03-04" replace={{ habits: <p>Lead row</p> }} />)
    expect(screen.getByText('Lead row')).toBeInTheDocument()
    expect(screen.queryByText('Habits 2026-03-04')).not.toBeInTheDocument()
  })

  it('renders an empty list when there are no widgets', () => {
    render(<TodayGrid widgets={[]} date="2026-03-04" />)
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })
})
