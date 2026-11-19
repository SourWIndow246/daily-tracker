import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { addDays, todayKey } from '@/core/dates'
import { create } from '@/core/repo'
import { ToastProvider } from '@/ui/Toast'
import { HabitForm } from './HabitForm'
import { HabitStatsPage } from './HabitStatsPage'
import { HabitsPage } from './HabitsPage'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const newHabit = (name: string, order: number, over = {}) =>
  create('habits', {
    name,
    icon: 'BookOpen',
    color: 'teal',
    schedule: { kind: 'daily' },
    archived: false,
    order,
    ...over,
  })

function renderApp(url: string) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/habits" element={<HabitsPage />} />
          <Route path="/habits/new" element={<HabitForm />} />
          <Route path="/habits/:id" element={<HabitForm />} />
          <Route path="/habits/:id/stats" element={<HabitStatsPage />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  )
}

describe('HabitsPage', () => {
  it('shows an empty state with a create action', async () => {
    renderApp('/habits')
    expect(await screen.findByText(/no habits yet/i)).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /add (a )?habit/i }).length).toBeGreaterThan(0)
  })

  it('shows today progress and a check button, and hides reorder arrows by default', async () => {
    const h = await newHabit('Alpha', 0)
    await newHabit('Beta', 1)
    const user = userEvent.setup()
    renderApp('/habits')
    expect(await screen.findByText('0 of 2 done today')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /move alpha/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /alpha, mark done today/i }))
    expect(await screen.findByText('1 of 2 done today')).toBeInTheDocument()
    const logs = await db.habitLogs.where('habitId').equals(h.id).toArray()
    expect(logs[0]?.done).toBe(true)
  })

  it('reorders with the up/down buttons in Edit order mode', async () => {
    const a = await newHabit('Alpha', 0)
    const b = await newHabit('Beta', 1)
    const user = userEvent.setup()
    renderApp('/habits')
    await screen.findByText('Alpha')
    await user.click(screen.getByRole('button', { name: /edit order/i }))
    expect(screen.getByRole('button', { name: /move alpha up/i })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /move beta up/i }))
    await waitFor(async () => {
      expect((await db.habits.get(b.id))?.order).toBeLessThan(
        (await db.habits.get(a.id))?.order ?? 0,
      )
    })
    await waitFor(() => expect(screen.getAllByRole('listitem')[0]).toHaveTextContent(/Beta/))
  })

  it('keeps archived habits in a collapsed section and can restore them', async () => {
    const h = await newHabit('Old', 0, { archived: true })
    const user = userEvent.setup()
    renderApp('/habits')
    await user.click(await screen.findByText(/archived \(1\)/i))
    await user.click(screen.getByRole('button', { name: /restore old/i }))
    await waitFor(async () => expect((await db.habits.get(h.id))?.archived).toBe(false))
  })
})

describe('HabitForm', () => {
  it('requires a name', async () => {
    const user = userEvent.setup()
    renderApp('/habits/new')
    await user.click(await screen.findByRole('button', { name: /save/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/name/i)
    expect(await db.habits.count()).toBe(0)
  })

  it('creates a weekly habit with the chosen icon and colour', async () => {
    const user = userEvent.setup()
    renderApp('/habits/new')
    await user.type(await screen.findByLabelText(/name/i), 'Run')
    await user.click(screen.getByRole('radio', { name: /dumbbell/i }))
    await user.click(screen.getByRole('radio', { name: /^rose$/i }))
    await user.click(screen.getByRole('radio', { name: /times a week/i }))
    await user.click(screen.getByRole('button', { name: /increase times per week/i }))
    await user.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(async () => expect(await db.habits.count()).toBe(1))
    const row = await db.habits.toCollection().first()
    expect(row).toMatchObject({
      name: 'Run',
      icon: 'Dumbbell',
      color: 'rose',
      schedule: { kind: 'weekly', timesPerWeek: 4 },
      archived: false,
    })
  })

  it('edits an existing habit', async () => {
    const h = await newHabit('Read', 0)
    const user = userEvent.setup()
    renderApp(`/habits/${h.id}`)
    const input = await screen.findByLabelText(/name/i)
    await waitFor(() => expect(input).toHaveValue('Read'))
    await user.clear(input)
    await user.type(input, 'Read more')
    await user.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(async () => expect((await db.habits.get(h.id))?.name).toBe('Read more'))
  })

  it('soft-deletes after confirmation', async () => {
    const h = await newHabit('Read', 0)
    const user = userEvent.setup()
    renderApp(`/habits/${h.id}`)
    await user.click(await screen.findByRole('button', { name: /^delete habit$/i }))
    await user.click(await screen.findByRole('button', { name: /yes, delete/i }))
    await waitFor(async () => expect((await db.habits.get(h.id))?.deletedAt).not.toBeNull())
  })
})

describe('HabitForm return path', () => {
  it('goes back to Today after saving when opened from there', async () => {
    const user = userEvent.setup()
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={[{ pathname: '/habits/new', state: { from: '/' } }]}>
          <Routes>
            <Route path="/" element={<p>Today screen</p>} />
            <Route path="/habits" element={<p>Habits screen</p>} />
            <Route path="/habits/new" element={<HabitForm />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    )
    await user.type(await screen.findByLabelText(/name/i), 'Stretch')
    await user.click(screen.getByRole('button', { name: /save/i }))
    expect(await screen.findByText('Today screen')).toBeInTheDocument()
    expect(await screen.findByText('Habit added')).toBeInTheDocument()
  })

  it('suggests an icon from the name until one is picked', async () => {
    const user = userEvent.setup()
    renderApp('/habits/new')
    await user.type(await screen.findByLabelText(/name/i), 'Read daily')
    expect(screen.getByRole('radio', { name: 'BookOpen' })).toBeChecked()
  })
})

describe('HabitStatsPage', () => {
  it('shows streaks and completion for the habit', async () => {
    const h = await newHabit('Read', 0)
    await db.habits.update(h.id, { createdAt: Date.now() - 10 * 86_400_000 })
    for (const n of [0, -1, -2]) {
      await create('habitLogs', { habitId: h.id, date: addDays(todayKey(), n), done: true })
    }
    renderApp(`/habits/${h.id}/stats`)
    expect(await screen.findByRole('heading', { name: /read/i, level: 1 })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByText('Current streak').nextSibling).toHaveTextContent('3'),
    )
    expect(screen.getByText('Best streak').nextSibling).toHaveTextContent('3')
    expect(screen.getByRole('group', { name: /last 12 weeks/i })).toBeInTheDocument()
  })

  it('handles a missing habit', async () => {
    renderApp('/habits/nope/stats')
    expect(await screen.findByText(/couldn.t find that habit/i)).toBeInTheDocument()
  })
})
