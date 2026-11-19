import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { create } from '@/core/repo'
import { todayKey } from '@/core/dates'
import { InsightCardsGrid } from './InsightCardsGrid'
import { YearHeatmap } from './YearHeatmap'

vi.mock('@/app/registry', () => ({
  registry: {
    insightCards: [
      { id: 'late', order: 9, Component: () => <p>Late card</p> },
      { id: 'early', order: 1, Component: () => <p>Early card</p> },
    ],
  },
}))

function Where() {
  const loc = useLocation()
  return <output aria-label="location">{loc.pathname + loc.search}</output>
}

describe('InsightCardsGrid', () => {
  it('renders every provided card in order', () => {
    const range = { from: '2026-03-02', to: '2026-03-08' }
    render(
      <InsightCardsGrid
        range={range}
        cards={[
          { id: 'b', order: 2, Component: () => <p>Card B</p> },
          { id: 'a', order: 1, Component: () => <p>Card A</p> },
        ]}
      />,
    )
    const items = screen.getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual(['Card A', 'Card B'])
  })

  it('passes the range to each card', () => {
    render(
      <InsightCardsGrid
        range={{ from: '2026-03-02', to: '2026-03-08' }}
        cards={[
          { id: 'a', order: 1, Component: ({ range }) => <p>{`${range.from}..${range.to}`}</p> },
        ]}
      />,
    )
    expect(screen.getByText('2026-03-02..2026-03-08')).toBeInTheDocument()
  })

  it('keeps rendering the others when one card throws', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const Boom = () => {
      throw new Error('boom')
    }
    render(
      <InsightCardsGrid
        range={{ from: '2026-03-02', to: '2026-03-08' }}
        cards={[
          { id: 'a', order: 1, Component: Boom },
          { id: 'b', order: 2, Component: () => <p>Still here</p> },
        ]}
      />,
    )
    expect(screen.getByText('Still here')).toBeInTheDocument()
    spy.mockRestore()
  })
})

describe('YearHeatmap', () => {
  it('opens the clicked day on the Today page', async () => {
    render(
      <MemoryRouter initialEntries={['/insights']}>
        <YearHeatmap
          parts={{ '2026-03-02': { mood: 0.8 } }}
          scores={{ '2026-03-02': 0.8 }}
          today="2026-03-04"
          weekStartsOn={1}
        />
        <Where />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('button', { name: /Mon, 2 Mar,? 2026: day score 80%/ }))
    expect(screen.getByLabelText('location')).toHaveTextContent('/?date=2026-03-02')
  })

  it('describes the score breakdown on each day and says when nothing is logged', () => {
    render(
      <MemoryRouter>
        <YearHeatmap
          parts={{ '2026-03-02': { mood: 0.8, sleep: 0.5 } }}
          scores={{ '2026-03-02': 0.65 }}
          today="2026-03-04"
          weekStartsOn={1}
        />
      </MemoryRouter>,
    )
    expect(
      screen.getByRole('button', { name: /mood 80%, sleep 50% of goal/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Tue, 3 Mar,? 2026: nothing logged/ })).toBeInTheDocument()
    expect(screen.getByText('1 day with something logged.')).toBeInTheDocument()
  })
})

describe('InsightsPage', () => {
  it('shows stats with deltas, the heatmap and registry cards', async () => {
    const { default: InsightsPage } = await import('./InsightsPage')
    await create('workouts', { date: todayKey(), type: 'run', minutes: 30, intensity: 2 })
    render(
      <MemoryRouter>
        <InsightsPage />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Insights' })).toBeInTheDocument()
    const stats = await screen.findByLabelText('Headline numbers')
    expect(within(stats).getByText('Up 1 vs previous')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Daily score for the past year' })).toBeInTheDocument()
    expect(screen.getByText('Early card')).toBeInTheDocument()
    const lis = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(lis.indexOf('Early card')).toBeLessThan(lis.indexOf('Late card'))

    const lastWeek = screen.getByRole('button', { name: 'Last week' })
    await userEvent.click(lastWeek)
    expect(lastWeek).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'This week' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })
})
