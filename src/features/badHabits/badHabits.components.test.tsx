import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { format } from 'date-fns'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { Layout } from '@/app/Layout'
import { registry } from '@/app/registry'
import { addDays, fromKey, todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import { ToastProvider } from '@/ui/Toast'
import { BadHabitsPage } from './BadHabitsPage'
import { BadHabitsWidget } from './BadHabitsWidget'

const TODAY = todayKey()

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

function page(path = '/habits/bad') {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/habits/bad" element={<BadHabitsPage />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  )
}

const widget = (date = TODAY) =>
  render(
    <ToastProvider>
      <MemoryRouter>
        <BadHabitsWidget date={date} />
      </MemoryRouter>
    </ToastProvider>,
  )

const habit = (name: string, order = 0, extra: { note?: string; archived?: boolean } = {}) =>
  create('badHabits', { name, archived: false, order, ...extra })
const clean = (id: string, date: string) =>
  create('badHabitLogs', { badHabitId: id, date, clean: true })
const logs = () => db.badHabitLogs.filter((l) => l.deletedAt === null).toArray()

describe('empty state', () => {
  it('invites a first habit, and tapping an idea fills the name', async () => {
    const user = userEvent.setup()
    page()
    expect(await screen.findByText(/one clean day at a time/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Late-night snacking' }))
    expect(screen.getByLabelText('What do you want to stop?')).toHaveValue('Late-night snacking')
    await user.click(screen.getByRole('button', { name: 'Add bad habit' }))
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Late-night snacking' }),
    ).toBeInTheDocument()
    expect(await db.badHabits.count()).toBe(1)
  })

  it('asks for a name rather than saving a blank one', async () => {
    const user = userEvent.setup()
    page()
    await user.click(await screen.findByRole('button', { name: 'Add bad habit' }))
    expect(await screen.findByText('Give it a name.')).toBeInTheDocument()
    expect(await db.badHabits.count()).toBe(0)
  })
})

describe('logging clean days', () => {
  it('shows the stats, toggles today on and off, and keeps one row', async () => {
    const h = await habit('Doomscrolling', 0, { note: 'Sleep better' })
    await clean(h.id, addDays(TODAY, -1))
    await clean(h.id, addDays(TODAY, -2))
    const user = userEvent.setup()
    page()
    expect(await screen.findByText('Sleep better')).toBeInTheDocument()
    const stat = (label: string) => screen.getByText(label).nextElementSibling
    expect(stat('Streak')).toHaveTextContent('2 days')
    expect(stat('Last 30 days')).toHaveTextContent('2 clean')
    expect(screen.getByRole('img', { name: '2 of the last 30 days clean' })).toBeInTheDocument()

    const toggle = screen.getByRole('button', { name: 'Stayed clean today: Doomscrolling' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await user.click(toggle)
    await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'true'))
    expect(stat('Streak')).toHaveTextContent('3 days')
    expect(screen.getByRole('img', { name: '3 of the last 30 days clean' })).toBeInTheDocument()

    await user.click(toggle)
    await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'false'))
    expect(stat('Streak')).toHaveTextContent('2 days')
    expect(await logs()).toHaveLength(3)
  })

  it('logs an earlier day from the day row, and offers 8 days', async () => {
    const h = await habit('Doomscrolling')
    const user = userEvent.setup()
    page()
    const row = await screen.findByRole('group', { name: 'Day to log' })
    expect(within(row).getAllByRole('button')).toHaveLength(8)
    const back = addDays(TODAY, -3)
    await user.click(
      within(row).getByRole('button', { name: format(fromKey(back), 'EEEE d MMMM') }),
    )
    const toggle = await screen.findByRole('button', { name: /^Stayed clean on / })
    await user.click(toggle)
    await waitFor(async () => expect(await logs()).toHaveLength(1))
    expect((await logs())[0]).toMatchObject({ badHabitId: h.id, date: back, clean: true })
  })

  it('falls back to today when the date in the address is too old or in the future', async () => {
    await habit('Doomscrolling')
    page(`/habits/bad?date=${addDays(TODAY, -30)}`)
    expect(
      await screen.findByRole('button', { name: 'Stayed clean today: Doomscrolling' }),
    ).toBeInTheDocument()
  })
})

describe('managing habits', () => {
  it('adds another from the header, edits it, and clears the note', async () => {
    await habit('Doomscrolling', 0, { note: 'old reason' })
    const user = userEvent.setup()
    page()
    await user.click(await screen.findByRole('button', { name: 'Add bad habit' }))
    let dialog = await screen.findByRole('dialog', { name: 'Add a bad habit' })
    await user.type(within(dialog).getByLabelText('What do you want to stop?'), 'Nail biting')
    await user.click(within(dialog).getByRole('button', { name: 'Add' }))
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Nail biting' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Edit Doomscrolling' }))
    dialog = await screen.findByRole('dialog', { name: 'Edit bad habit' })
    const why = within(dialog).getByLabelText(/Why I'm quitting/)
    expect(why).toHaveValue('old reason')
    await user.clear(why)
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(async () => {
      const row = (await db.badHabits.toArray()).find((r) => r.name === 'Doomscrolling')
      expect(row).toBeDefined()
      expect(row).not.toHaveProperty('note')
    })
  })

  it('reorders with Edit order, showing slim rows while editing', async () => {
    const a = await habit('Doomscrolling', 0)
    const b = await habit('Hitting snooze', 1)
    const user = userEvent.setup()
    page()
    await screen.findByText('Doomscrolling')
    await user.click(screen.getByRole('button', { name: /edit order/i }))
    expect(screen.queryByRole('button', { name: /stayed clean/i })).toBeNull()
    expect(screen.getByRole('button', { name: /move doomscrolling up/i })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /move hitting snooze up/i }))
    await waitFor(async () => {
      expect((await db.badHabits.get(b.id))?.order).toBeLessThan(
        (await db.badHabits.get(a.id))?.order ?? 0,
      )
    })
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(await screen.findAllByRole('button', { name: /stayed clean/i })).toHaveLength(2)
  })

  it('has no Edit order with a single habit', async () => {
    await habit('Doomscrolling', 0)
    page()
    await screen.findByText('Doomscrolling')
    expect(screen.queryByRole('button', { name: /edit order/i })).toBeNull()
  })

  it('shows long names in full', async () => {
    const name = 'Scrolling my phone in bed instead of sleeping, every single night of the week'
    await habit(name)
    page()
    const heading = await screen.findByRole('heading', { level: 2, name })
    expect(heading.className).not.toMatch(/truncate/)
    expect(heading.className).toMatch(/break-words/)
  })

  it('archives, restores from the archive list, and deletes with Undo', async () => {
    await habit('Doomscrolling')
    const user = userEvent.setup()
    page()
    await user.click(await screen.findByRole('button', { name: 'Edit Doomscrolling' }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Archive' }),
    )
    await screen.findByText(/one clean day at a time/i)
    await user.click(screen.getByText('Archived (1)'))
    await user.click(screen.getByRole('button', { name: 'Restore Doomscrolling' }))
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Doomscrolling' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit Doomscrolling' }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
    )
    await screen.findByText(/one clean day at a time/i)
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Doomscrolling' }),
    ).toBeInTheDocument()
  })
})

describe('Today card', () => {
  it('renders nothing without bad habits (or with only archived ones)', async () => {
    widget()
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('heading', { name: 'Bad habits' })).not.toBeInTheDocument()
    await habit('Old one', 0, { archived: true })
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('heading', { name: 'Bad habits' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('counts clean habits and toggles them', async () => {
    const a = await habit('Doomscrolling', 0)
    await habit('Snacking', 1)
    await habit('Nail biting', 2)
    await clean(a.id, TODAY)
    const user = userEvent.setup()
    widget()
    expect(await screen.findByText('1 of 3 clean today')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Bad habits/ })).toHaveAttribute('href', '/habits/bad')
    await user.click(screen.getByRole('button', { name: 'Stayed clean today: Snacking' }))
    expect(await screen.findByText('2 of 3 clean today')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Stayed clean today: Doomscrolling' }))
    expect(await screen.findByText('1 of 3 clean today')).toBeInTheDocument()
  })

  it('logs a past day it is showing, but not one beyond the window', async () => {
    await habit('Doomscrolling')
    const user = userEvent.setup()
    const { unmount } = widget(addDays(TODAY, -2))
    expect(await screen.findByText('0 of 1 clean that day')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Stayed clean on / }))
    expect(await screen.findByText('1 of 1 clean that day')).toBeInTheDocument()
    unmount()
    widget(addDays(TODAY, -20))
    expect(await screen.findByRole('button', { name: /^Stayed clean on / })).toBeDisabled()
  })
})

describe('in the app shell', () => {
  const shell = (path: string) =>
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<Layout />}>
              {registry.routes.map((r) => (
                <Route key={r.path} path={r.path} element={r.element} />
              ))}
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    )

  it('has a third Habits tab, and the Habits nav stays highlighted on the page', async () => {
    shell('/habits/bad')
    expect(await screen.findByRole('heading', { level: 1, name: 'Habits' })).toBeInTheDocument()
    const tabs = await screen.findByRole('navigation', { name: 'Habit types' })
    const links = within(tabs).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Daily', 'Weekly', 'Bad habits'])
    expect(links[2]).toHaveAttribute('aria-current', 'page')
    expect(links[0]).not.toHaveAttribute('aria-current')
    const habitsNav = screen
      .getAllByRole('link', { name: 'Habits' })
      .filter((l) => l.getAttribute('href') === '/habits')
    expect(habitsNav.length).toBeGreaterThan(0)
    for (const l of habitsNav) expect(l).toHaveAttribute('aria-current', 'page')
  })

  it('does not collide with the habit editor route', () => {
    const paths = registry.routes.map((r) => r.path)
    expect(paths).toContain('/habits/bad')
    expect(registry.todayWidgets.map((w) => w.id)).toContain('bad-habits')
  })
})
