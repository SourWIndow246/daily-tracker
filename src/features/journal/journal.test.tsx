import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { upsertForDate } from '@/core/repo'
import { JournalEditor } from './JournalEditor'
import JournalPage from './JournalPage'
import { ToastProvider } from '@/ui/Toast'
import { JournalToday } from './JournalToday'
import { QuickAddJournal } from './QuickAddJournal'
import { dailyPrompt } from './logic'

beforeEach(async () => {
  await db.journal.clear()
})

const today = todayKey()

describe('JournalEditor autosave', () => {
  it('saves once after 800 ms of quiet, shows Saved, and keeps one row per day', async () => {
    const user = userEvent.setup()
    render(<JournalEditor date={today} />)
    const box = await screen.findByLabelText('Journal entry')
    await user.type(box, 'Hello')
    expect(await db.journal.count()).toBe(0) // debounced, not yet written
    await waitFor(async () => expect(await db.journal.count()).toBe(1), { timeout: 3000 })
    expect(await screen.findByText('Saved')).toBeInTheDocument()

    await user.type(box, ' world')
    await waitFor(async () => expect((await db.journal.toArray())[0]?.body).toBe('Hello world'), {
      timeout: 3000,
    })
    expect(await db.journal.count()).toBe(1)
  })

  it('shows what another device wrote, and builds on it', async () => {
    const user = userEvent.setup()
    await upsertForDate('journal', today, { date: today, body: 'Mine' })
    render(<JournalEditor date={today} />)
    const box = await screen.findByDisplayValue('Mine')
    await upsertForDate('journal', today, { date: today, body: 'Mine\n\nFrom the phone' })
    await waitFor(() => expect(box).toHaveValue('Mine\n\nFrom the phone'))
    await user.type(box, '!')
    await waitFor(
      async () => expect((await db.journal.toArray())[0]?.body).toBe('Mine\n\nFrom the phone!'),
      { timeout: 3000 },
    )
  })

  it('does not create a row for an untouched empty entry', async () => {
    render(<JournalEditor date={today} />)
    await screen.findByLabelText('Journal entry')
    expect(await db.journal.count()).toBe(0)
  })

  it('upsertForDate keeps one row per day', async () => {
    await upsertForDate('journal', today, { date: today, body: 'a' })
    await upsertForDate('journal', today, { date: today, body: 'b' })
    expect(await db.journal.count()).toBe(1)
  })

  it('inserts the daily prompt as a heading', async () => {
    render(<JournalEditor date={today} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Use prompt' }))
    expect((screen.getByLabelText('Journal entry') as HTMLTextAreaElement).value).toBe(
      `## ${dailyPrompt(today)}\n\n`,
    )
  })

  it('loads an existing entry for the day', async () => {
    await upsertForDate('journal', today, { date: today, body: 'Already here' })
    render(<JournalEditor date={today} />)
    expect(await screen.findByDisplayValue('Already here')).toBeInTheDocument()
  })
})

describe('XSS safety', () => {
  it('renders an <img onerror> body inertly in the preview', async () => {
    await upsertForDate('journal', today, {
      date: today,
      body: '<img src=x onerror=alert(1)>\n\n<script>alert(2)</script>\n\n[x](javascript:alert(3))',
    })
    const { container } = render(<JournalEditor date={today} />)
    await userEvent.click(await screen.findByRole('tab', { name: 'Preview' }))
    await waitFor(() => expect(container.querySelector('.markdown')).not.toBeNull())
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('script')).toBeNull()
    expect(container.innerHTML).not.toMatch(/onerror/i)
    expect(container.innerHTML).not.toMatch(/javascript:/i)
  })
})

describe('JournalPage', () => {
  it('lists past entries (not today) and filters with highlight', async () => {
    await upsertForDate('journal', addDays(today, -1), {
      date: addDays(today, -1),
      body: 'Great coffee with Sam',
    })
    await upsertForDate('journal', addDays(today, -2), {
      date: addDays(today, -2),
      body: 'Quiet day at home',
    })
    render(
      <MemoryRouter>
        <JournalPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText(/Great coffee with Sam/)).toBeInTheDocument()
    expect(screen.getByText(/Quiet day at home/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Search entries'), 'COFFEE')
    await waitFor(() => expect(screen.queryByText(/Quiet day at home/)).toBeNull())
    const mark = document.querySelector('mark')
    expect(mark?.textContent).toBe('coffee')
  })

  it('treats searched markup as text', async () => {
    const d = addDays(today, -1)
    await upsertForDate('journal', d, { date: d, body: '<img src=x onerror=alert(1)> picture' })
    const { container } = render(
      <MemoryRouter>
        <JournalPage />
      </MemoryRouter>,
    )
    await userEvent.type(await screen.findByLabelText('Search entries'), 'picture')
    await waitFor(() => expect(container.querySelector('mark')).not.toBeNull())
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>')
  })

  it('pages past entries 20 at a time', async () => {
    for (let i = 1; i <= 25; i++) {
      const d = addDays(today, -i)
      await upsertForDate('journal', d, { date: d, body: `Entry number ${i}` })
    }
    render(
      <MemoryRouter>
        <JournalPage />
      </MemoryRouter>,
    )
    await screen.findByText(/Entry number 1$/)
    expect(screen.getAllByRole('button', { name: /Read entry/ })).toHaveLength(20)
    await userEvent.click(screen.getByRole('button', { name: 'Show 5 more' }))
    expect(screen.getAllByRole('button', { name: /Read entry/ })).toHaveLength(25)
  })
})

describe('JournalToday', () => {
  const renderIt = () =>
    render(
      <ToastProvider>
        <JournalToday date={today} />
      </ToastProvider>,
    )

  it('prompts to write and opens the entry form in a sheet', async () => {
    const user = userEvent.setup()
    renderIt()
    expect(await screen.findByText('Write about today')).toBeInTheDocument()
    expect(screen.queryByLabelText('Journal entry')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Write' }))
    expect(await screen.findByLabelText('Journal entry')).toBeInTheDocument()
  })

  it("shows today's entry in the row and saves edits to the same row", async () => {
    await upsertForDate('journal', today, { date: today, body: 'One' })
    const user = userEvent.setup()
    renderIt()
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    const box = await screen.findByDisplayValue('One')
    await user.type(box, ' two')
    await user.click(screen.getByRole('button', { name: 'Save entry' }))
    await waitFor(async () => expect((await db.journal.toArray())[0]?.body).toBe('One two'))
    expect(await db.journal.count()).toBe(1)
    expect(await screen.findByText('One two')).toBeInTheDocument()
  })
})

describe('QuickAddJournal', () => {
  it('saves the entry on Save and closes', async () => {
    let closed = false
    const user = userEvent.setup()
    render(
      <ToastProvider>
        <QuickAddJournal date={today} onDone={() => (closed = true)} />
      </ToastProvider>,
    )
    await user.type(await screen.findByLabelText('Journal entry'), 'Good day')
    await user.click(screen.getByRole('button', { name: 'Save entry' }))
    await waitFor(() => expect(closed).toBe(true))
    expect((await db.journal.toArray())[0]?.body).toBe('Good day')
  })
})
