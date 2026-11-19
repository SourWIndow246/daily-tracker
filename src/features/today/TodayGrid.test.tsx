import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
  it('groups widgets into Check-in, Do and Capture bands, each labelled', () => {
    render(<TodayGrid widgets={widgets} date="2026-03-04" />)
    const [checkin, doBand, capture, ...rest] = screen.getAllByRole('region')
    const regions = [checkin, doBand, capture]
    expect(rest).toHaveLength(0)
    expect(regions.map((r) => r?.getAttribute('id'))).toEqual([
      'band-checkin',
      'band-do',
      'band-capture',
    ])
    expect(within(checkin as HTMLElement).getByText('Mood 2026-03-04')).toBeInTheDocument()
    expect(within(doBand as HTMLElement).getByText('Habits 2026-03-04')).toBeInTheDocument()
    expect(within(capture as HTMLElement).getByText('Journal 2026-03-04')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Check-in' })).toBeInTheDocument()
  })

  it('puts widgets it does not know in Capture and skips empty bands', () => {
    render(
      <TodayGrid
        widgets={[{ id: 'mystery', order: 1, size: 'sm', Component: W('Mystery') }]}
        date="2026-03-04"
      />,
    )
    expect(screen.getAllByRole('region')).toHaveLength(1)
    expect(screen.getByRole('region', { name: 'Capture' })).toHaveTextContent('Mystery')
  })

  it('folds a finished band to its summary and expands again on tap', async () => {
    const user = userEvent.setup()
    render(
      <TodayGrid
        widgets={widgets}
        date="2026-03-04"
        summaries={{ checkin: 'Mood Good, Slept 7.7 h, Water 8/8' }}
      />,
    )
    const fold = await screen.findByRole('button', { name: /Mood Good, Slept 7.7 h/ })
    expect(screen.queryByText('Mood 2026-03-04')).not.toBeInTheDocument()
    await user.click(fold)
    expect(await screen.findByText('Mood 2026-03-04')).toBeInTheDocument()
  })

  it('shows a hint and leading content for a band', () => {
    render(
      <TodayGrid
        widgets={widgets}
        date="2026-03-04"
        notes={{ checkin: 'Takes 5 seconds' }}
        leading={{ do: <p>Lead row</p> }}
      />,
    )
    expect(screen.getByText('Takes 5 seconds')).toBeInTheDocument()
    expect(screen.getByText('Lead row')).toBeInTheDocument()
  })

  it('renders nothing when there are no widgets', () => {
    const { container } = render(<TodayGrid widgets={[]} date="2026-03-04" />)
    expect(container.querySelector('section')).toBeNull()
  })
})
