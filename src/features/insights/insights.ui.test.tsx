import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import { ToastProvider } from '@/ui/Toast'
import { addDays, todayKey } from '@/core/dates'
import { InsightCardsGrid } from './InsightCardsGrid'
import { BestDayOfWeekCard } from './BestDayOfWeekCard'
import { Delta } from './HeadlineStats'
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
    expect(screen.getByRole('button', { name: /mood 80%, sleep 50% of goal/ })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Tue, 3 Mar,? 2026: nothing logged/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('1 day with something logged.')).toBeInTheDocument()
  })

  it('starts at the first logged week with correct month labels, not a year back', () => {
    render(
      <MemoryRouter>
        <YearHeatmap
          parts={{ '2026-02-26': { mood: 0.8 } }}
          scores={{ '2026-02-26': 0.8 }}
          today="2026-03-04"
          weekStartsOn={1}
        />
      </MemoryRouter>,
    )
    // 5 weeks minimum: Mon 2026-02-02 .. Sun 2026-03-08 = 35 cells, 28 of them real days up to today.
    expect(screen.getAllByRole('button')).toHaveLength(31)
    expect(screen.getByRole('button', { name: /Mon, 2 Feb,? 2026/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Jan,? 2026/ })).toBeNull()
    expect(screen.getByText('Feb')).toBeInTheDocument()
    expect(screen.getByText('Mar')).toBeInTheDocument()
  })

  it('shows a friendly empty state with no logs', () => {
    render(
      <MemoryRouter>
        <YearHeatmap parts={{}} scores={{}} today="2026-03-04" weekStartsOn={1} />
      </MemoryRouter>,
    )
    expect(screen.getByText('Your year fills in as you log.')).toBeInTheDocument()
    expect(screen.queryByRole('group')).toBeNull()
  })
})

describe('InsightsPage', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })

  it('shows stats with deltas, the heatmap and registry cards', { timeout: 20_000 }, async () => {
    const { default: InsightsPage } = await import('./InsightsPage')
    await create('workouts', { date: todayKey(), type: 'run', minutes: 30, intensity: 2 })
    render(
      <MemoryRouter>
        <ToastProvider>
          <InsightsPage />
        </ToastProvider>
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Trends' })).toBeInTheDocument()
    const stats = await screen.findByLabelText('Headline numbers')
    expect(within(stats).getByText('First this period')).toBeInTheDocument()
    expect(screen.getByText('Your year')).toBeInTheDocument()
    expect(screen.getByText('Early card')).toBeInTheDocument()
    const lis = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(lis.indexOf('Early card')).toBeLessThan(lis.indexOf('Late card'))

    const lastWeek = screen.getByRole('button', { name: '7 days' })
    await userEvent.click(lastWeek)
    expect(lastWeek).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('opens the view named in ?view= and keeps one shared range control', async () => {
    const { default: InsightsPage } = await import('./InsightsPage')
    render(
      <MemoryRouter initialEntries={['/insights?view=mood']}>
        <ToastProvider>
          <InsightsPage />
        </ToastProvider>
      </MemoryRouter>,
    )
    expect(screen.getByRole('tab', { name: 'Mood', selected: true })).toBeInTheDocument()
    expect(await screen.findByText('No mood logged yet')).toBeInTheDocument()
    expect(screen.getAllByRole('group', { name: 'Date range' })).toHaveLength(1)
    await userEvent.click(screen.getByRole('tab', { name: 'Habits' }))
    expect(screen.getByRole('tab', { name: 'Habits', selected: true })).toBeInTheDocument()
    expect(screen.getAllByRole('group', { name: 'Date range' })).toHaveLength(1)
  })

  it('shows progress toward 7 days instead of a chart with too little data', async () => {
    const { default: InsightsPage } = await import('./InsightsPage')
    for (const n of [1, 2, 3]) {
      await create('moodLogs', { date: addDays(todayKey(), -n), mood: 3, energy: 3, tags: [] })
    }
    render(
      <MemoryRouter initialEntries={['/insights?view=mood']}>
        <ToastProvider>
          <InsightsPage />
        </ToastProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Not enough data yet')).toBeInTheDocument()
    expect(screen.getByText('3 of 7 days')).toBeInTheDocument()
  })

  it('moves delete into the edit sheet and restores it with Undo', async () => {
    const { default: InsightsPage } = await import('./InsightsPage')
    await create('workouts', { date: todayKey(), type: 'Run', minutes: 30, intensity: 2 })
    render(
      <MemoryRouter initialEntries={['/insights?view=workouts']}>
        <ToastProvider>
          <InsightsPage />
        </ToastProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText(/Run, 30 min/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Edit/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete entry' }))
    await screen.findByText('Entry deleted')
    await waitFor(() => expect(screen.queryByText(/Run, 30 min/)).not.toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText(/Run, 30 min/)).toBeInTheDocument()
  }, 20_000)
})

describe('Delta', () => {
  const f = (n: number) => String(n)
  it('says "No data yet" when the current period is empty', () => {
    render(<Delta current={null} previous={3} format={f} />)
    expect(screen.getByText('No data yet')).toBeInTheDocument()
  })
  it('renders nothing without a previous number', () => {
    const { container } = render(<Delta current={3} previous={null} format={f} />)
    expect(container).toBeEmptyDOMElement()
  })
  it('says "First this period" when the previous period was zero', () => {
    render(<Delta current={4} previous={0} format={f} />)
    expect(screen.getByText('First this period')).toBeInTheDocument()
    expect(screen.queryByText(/vs previous/)).toBeNull()
  })
  it('renders nothing when both periods are zero', () => {
    const { container } = render(<Delta current={0} previous={0} format={f} />)
    expect(container).toBeEmptyDOMElement()
  })
  it('still reports real changes', () => {
    render(<Delta current={5} previous={3} format={f} />)
    expect(screen.getByText('Up 2 vs previous')).toBeInTheDocument()
  })
})

describe('BestDayOfWeekCard', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })
  it('asks for a week of data before charting', async () => {
    for (const n of [1, 2, 3]) {
      await create('moodLogs', { date: addDays(todayKey(), -n), mood: 3, energy: 3, tags: [] })
    }
    render(<BestDayOfWeekCard />)
    expect(await screen.findByText('Needs a week of data')).toBeInTheDocument()
  })
  it('charts once seven days are logged', async () => {
    for (let n = 1; n <= 7; n++) {
      await create('moodLogs', { date: addDays(todayKey(), -n), mood: 4, energy: 3, tags: [] })
    }
    render(<BestDayOfWeekCard />)
    expect(await screen.findByText(/is your strongest day/)).toBeInTheDocument()
  })
})
