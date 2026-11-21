import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { Layout } from '@/app/Layout'
import { filterRegistry, registry } from '@/app/registry'
import { addDays, todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import { DEFAULT_SETTINGS, setSettings } from '@/core/settings'
import type { Settings } from '@/core/types'
import { ToastProvider } from '@/ui/Toast'
import CyclePage from './CyclePage'
import { CycleWidget } from './CycleWidget'

const TODAY = todayKey()

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const settingsWith = (patch: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...patch })

function shell(path: string) {
  return render(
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
}

const wrap = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  )

const log = (date: string, flow: 'spotting' | 'light' | 'medium' | 'heavy' = 'medium') =>
  create('periodLogs', { date, flow, symptoms: [] })

describe('gating', () => {
  it('is hidden everywhere when the tracker is off', () => {
    for (const s of [
      settingsWith({}),
      settingsWith({ gender: 'male' }),
      settingsWith({ gender: 'female', cycleTracking: false }),
    ]) {
      const r = filterRegistry(registry, s)
      expect(r.nav.map((n) => n.id)).not.toContain('cycle')
      expect(r.todayWidgets.map((w) => w.id)).not.toContain('cycle-today')
      expect(r.quickAdd.map((q) => q.id)).not.toContain('cycle-log')
    }
  })

  it('is shown for women by default and for anyone who switches it on', () => {
    for (const s of [
      settingsWith({ gender: 'female' }),
      settingsWith({ gender: 'male', cycleTracking: true }),
      settingsWith({ cycleTracking: true }),
    ]) {
      const r = filterRegistry(registry, s)
      expect(r.nav.map((n) => n.id)).toContain('cycle')
      expect(r.nav.find((n) => n.id === 'cycle')?.label).toBe('Cycle')
      expect(r.mobileTabs.map((n) => n.id)).not.toContain('cycle')
      expect(r.todayWidgets.map((w) => w.id)).toContain('cycle-today')
      expect(r.quickAdd.map((q) => q.id)).toContain('cycle-log')
    }
  })

  it('off: the sidebar and quick-add have no Cycle, and /cycle explains instead of 404ing', async () => {
    const user = userEvent.setup()
    shell('/cycle')
    expect(await screen.findByText('Cycle tracker is off')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Turn it on in Me' })
    expect(link).toHaveAttribute('href', '/settings/profile')
    expect(screen.queryByRole('link', { name: 'Cycle' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add to today' }))
    await screen.findByRole('dialog')
    expect(screen.queryByRole('button', { name: /Log period/ })).not.toBeInTheDocument()
  })

  it('on: Cycle appears in the sidebar and quick-add, and the page loads', async () => {
    await setSettings({ gender: 'female' })
    const user = userEvent.setup()
    shell('/cycle')
    expect(await screen.findByRole('heading', { level: 1, name: 'Cycle' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cycle' })).toHaveAttribute('href', '/cycle')
    await user.click(screen.getByRole('button', { name: 'Add to today' }))
    expect(await screen.findByRole('button', { name: /Log period/ })).toBeInTheDocument()
  })

  it('switching it off again hides the page without deleting anything', async () => {
    await setSettings({ cycleTracking: true })
    await log(TODAY)
    wrap(<CyclePage />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Cycle' })).toBeInTheDocument()
    await setSettings({ cycleTracking: false })
    expect(await screen.findByText('Cycle tracker is off')).toBeInTheDocument()
    expect(await db.periodLogs.count()).toBe(1)
  })
})

describe('Today card', () => {
  it('asks for a first log and writes nothing until asked', async () => {
    wrap(<CycleWidget date={TODAY} />)
    expect(await screen.findByText('Log your period to see predictions')).toBeInTheDocument()
    expect(await db.periodLogs.count()).toBe(0)
  })

  it('shows the cycle day and next period, and logs today from the sheet', async () => {
    await log(addDays(TODAY, -9))
    const user = userEvent.setup()
    wrap(<CycleWidget date={TODAY} />)
    expect(await screen.findByText('Cycle day 10')).toBeInTheDocument()
    expect(screen.getByText(/next in ~19 days/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Log today' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Light' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect(await db.periodLogs.count()).toBe(2))
    expect(await screen.findByRole('button', { name: 'Edit today' })).toBeInTheDocument()
  })
})

describe('logging, editing and deleting', () => {
  it('logs a day with flow, symptoms and a note, and marks it on the calendar', async () => {
    await setSettings({ cycleTracking: true })
    const user = userEvent.setup()
    wrap(<CyclePage />)
    await user.click(await screen.findByRole('button', { name: 'Log today' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Medium' }))
    await user.click(within(dialog).getByRole('button', { name: 'Cramps' }))
    await user.click(within(dialog).getByRole('button', { name: 'Tired' }))
    await user.type(within(dialog).getByLabelText(/Note/), 'Rough start')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const [row] = await db.periodLogs.toArray()
    expect(row).toMatchObject({
      date: TODAY,
      flow: 'medium',
      symptoms: ['cramps', 'tired'],
      note: 'Rough start',
      dirty: 1,
    })
    expect(
      await screen.findByRole('button', { name: /today, medium flow, logged, 2 symptoms/ }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Day 1 of your cycle')).toBeInTheDocument()
  })

  it('needs a flow before saving', async () => {
    await setSettings({ cycleTracking: true })
    const user = userEvent.setup()
    wrap(<CyclePage />)
    await user.click(await screen.findByRole('button', { name: 'Log today' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Choose a flow first.')
    expect(await db.periodLogs.count()).toBe(0)
  })

  it('edits an existing day from the calendar, replacing the flow and clearing the note', async () => {
    await setSettings({ cycleTracking: true })
    const day = addDays(TODAY, -1)
    await create('periodLogs', { date: day, flow: 'light', symptoms: ['acne'], note: 'old' })
    const user = userEvent.setup()
    wrap(<CyclePage />)
    await user.click(await screen.findByRole('button', { name: /light flow, logged/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: 'Light' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(dialog).getByLabelText(/Note/)).toHaveValue('old')
    await user.click(within(dialog).getByRole('button', { name: 'Heavy' }))
    await user.clear(within(dialog).getByLabelText(/Note/))
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const rows = await db.periodLogs.toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ flow: 'heavy', symptoms: ['acne'] })
    expect(rows[0]).not.toHaveProperty('note')
  })

  it('deletes a day and Undo brings the same row back', async () => {
    await setSettings({ cycleTracking: true })
    const row = await log(addDays(TODAY, -1), 'heavy')
    const user = userEvent.setup()
    wrap(<CyclePage />)
    await user.click(await screen.findByRole('button', { name: /heavy flow, logged/ }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /Delete/ }))
    await waitFor(async () => expect((await db.periodLogs.get(row.id))?.deletedAt).not.toBeNull())
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /heavy flow, logged/ })).not.toBeInTheDocument(),
    )
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect((await db.periodLogs.get(row.id))?.deletedAt).toBeNull())
    expect(await screen.findByRole('button', { name: /heavy flow, logged/ })).toBeInTheDocument()
  })

  it('logging again after a delete revives the day instead of adding a second row', async () => {
    await setSettings({ cycleTracking: true })
    const row = await create('periodLogs', {
      date: TODAY,
      flow: 'light',
      symptoms: [],
      note: 'gone',
    })
    const { remove } = await import('@/core/repo')
    await remove('periodLogs', row.id)
    const user = userEvent.setup()
    wrap(<CyclePage />)
    await user.click(await screen.findByRole('button', { name: 'Log today' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Heavy' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect((await db.periodLogs.get(row.id))?.flow).toBe('heavy'))
    const rows = await db.periodLogs.toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ deletedAt: null })
    expect(rows[0]).not.toHaveProperty('note')
  })

  it('does not let you log a day that has not happened yet', async () => {
    await setSettings({ cycleTracking: true })
    const user = userEvent.setup()
    wrap(<CyclePage />)
    await screen.findByRole('grid')
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    const future = await screen.findByRole('button', { name: /^\w{3} 15 \w{3}, in the future/ })
    expect(future).toHaveAttribute('aria-disabled', 'true')
    await user.click(future)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('the page', () => {
  it('shows the header estimate, recent cycles and the disclaimer', async () => {
    await setSettings({ cycleTracking: true })
    for (const offset of [-60, -32, -4]) {
      for (let i = 0; i < 5; i++) await log(addDays(TODAY, offset + i))
    }
    wrap(<CyclePage />)
    expect(await screen.findByText('Day 5 of your cycle')).toBeInTheDocument()
    expect(screen.getByText(/Next period in ~\d+ days?/)).toBeInTheDocument()
    expect(screen.getByText(/Based on your last 2 cycles/)).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Recent cycles' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    expect(within(list).getByText(/Current cycle/)).toBeInTheDocument()
    expect(
      screen.getByText(
        'Predictions are estimates from your own logs, not medical advice, and not for contraception.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Calendar key' })).toBeInTheDocument()
  })

  it('labels the calendar as a grid with readable day names', async () => {
    await setSettings({ cycleTracking: true })
    wrap(<CyclePage />)
    const grid = await screen.findByRole('grid')
    expect(grid).toHaveAccessibleName(/Cycle calendar, /)
    expect(within(grid).getAllByRole('columnheader')).toHaveLength(7)
    expect(within(grid).getAllByRole('row').length).toBeGreaterThanOrEqual(5)
    expect(screen.getByRole('button', { name: /today, not logged/ })).toHaveAttribute(
      'tabindex',
      '0',
    )
  })

  it('starts the week on Sunday when asked', async () => {
    await setSettings({ cycleTracking: true, weekStartsOn: 0 })
    wrap(<CyclePage />)
    const grid = await screen.findByRole('grid')
    expect(within(grid).getAllByRole('columnheader')[0]).toHaveAttribute('aria-label', 'Sunday')
  })

  it('moves between days with the arrow keys', async () => {
    await setSettings({ cycleTracking: true })
    const user = userEvent.setup()
    wrap(<CyclePage />)
    const today = await screen.findByRole('button', { name: /today, not logged/ })
    today.focus()
    await user.keyboard('{ArrowLeft}')
    const yesterday = document.activeElement as HTMLElement
    expect(yesterday.dataset['date']).toBe(addDays(TODAY, -1))
  })

  it('invites a first log when nothing is there yet', async () => {
    await setSettings({ cycleTracking: true })
    wrap(<CyclePage />)
    expect(await screen.findByText(/Log your period to see predictions/)).toBeInTheDocument()
  })
})
