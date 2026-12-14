import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
import { HabitsToday } from './HabitsToday'
import { addHabitCount, reevaluateDay, setHabitCount, setHabitSkipped } from './habits.data'
import { weekProgressText } from './habits.logic'
import { currentStreak } from './habits.logic'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const newCountHabit = (name = 'Read', over = {}) =>
  create('habits', {
    name,
    icon: 'BookOpen',
    color: 'teal',
    schedule: { kind: 'daily' },
    archived: false,
    order: 0,
    target: 20,
    unit: 'pages',
    ...over,
  })

const logsOf = (id: string) => db.habitLogs.where('habitId').equals(id).toArray()

describe('count writes', () => {
  it('keeps one log per day and sets done at the target', async () => {
    const h = await newCountHabit()
    const d = todayKey()
    await addHabitCount({ id: h.id, target: 20 }, d, 5)
    await addHabitCount({ id: h.id, target: 20 }, d, 5)
    let logs = await logsOf(h.id)
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ count: 10, done: false })
    await addHabitCount({ id: h.id, target: 20 }, d, 10)
    logs = await logsOf(h.id)
    expect(logs[0]).toMatchObject({ count: 20, done: true })
    await setHabitCount({ id: h.id, target: 20 }, d, 0)
    logs = await logsOf(h.id)
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ count: 0, done: false })
  })

  it('does not lose rapid taps', async () => {
    const h = await newCountHabit()
    const d = todayKey()
    await Promise.all(
      Array.from({ length: 8 }, () => addHabitCount({ id: h.id, target: 20 }, d, 1)),
    )
    const logs = await logsOf(h.id)
    expect(logs).toHaveLength(1)
    expect(logs[0]?.count).toBe(8)
  })

  it('a done count day extends the ordinary streak', async () => {
    const h = await newCountHabit()
    const d = todayKey()
    await setHabitCount({ id: h.id, target: 20 }, d, 20)
    await setHabitCount({ id: h.id, target: 20 }, addDays(d, -1), 25)
    await setHabitCount({ id: h.id, target: 20 }, addDays(d, -2), 19)
    const logs = await logsOf(h.id)
    expect(currentStreak(h, logs, d, 1)).toBe(2)
  })

  it('re-evaluates only the given day when the target changes', async () => {
    const h = await newCountHabit()
    const d = todayKey()
    const y = addDays(d, -1)
    await setHabitCount({ id: h.id, target: 20 }, d, 15)
    await setHabitCount({ id: h.id, target: 20 }, y, 20)
    await reevaluateDay(h.id, d, 10)
    const byDate = Object.fromEntries((await logsOf(h.id)).map((l) => [l.date, l]))
    expect(byDate[d]).toMatchObject({ count: 15, done: true })
    expect(byDate[y]).toMatchObject({ count: 20, done: true })
    await reevaluateDay(h.id, d, 30)
    expect((await logsOf(h.id)).find((l) => l.date === d)?.done).toBe(false)
    expect((await logsOf(h.id)).find((l) => l.date === y)?.done).toBe(true)
  })
})

describe('HabitsToday with a count habit', () => {
  const renderToday = () =>
    render(
      <MemoryRouter>
        <HabitsToday date={todayKey()} />
      </MemoryRouter>,
    )

  it('adds one step per tap and finishes at the target', async () => {
    const h = await newCountHabit('Read', { target: 3, unit: 'pages' })
    const user = userEvent.setup()
    renderToday()
    const row = await screen.findByRole('button', { name: /Read/ })
    expect(screen.getByText('0 of 1 done')).toBeInTheDocument()
    await user.click(row)
    await waitFor(async () => expect((await logsOf(h.id))[0]?.count).toBe(1))
    expect(await screen.findByRole('img', { name: '1 of 3 pages' })).toBeInTheDocument()
    await user.click(row)
    await user.click(row)
    expect(await screen.findByRole('img', { name: '3 of 3 pages' })).toBeInTheDocument()
    expect(await screen.findByText('1 of 1 done')).toBeInTheDocument()
    expect((await logsOf(h.id))[0]).toMatchObject({ count: 3, done: true })
  })

  it('sizes the step to the target', async () => {
    const h = await newCountHabit('Walk', { target: 10000, unit: 'steps' })
    const user = userEvent.setup()
    renderToday()
    await user.click(await screen.findByRole('button', { name: /Walk/ }))
    await waitFor(async () => expect((await logsOf(h.id))[0]?.count).toBe(500))
  })

  it('resets the count from the long-press sheet', async () => {
    const h = await newCountHabit()
    await setHabitCount({ id: h.id, target: 20 }, todayKey(), 7)
    const user = userEvent.setup()
    renderToday()
    await screen.findByRole('img', { name: '7 of 20 pages' })
    await user.pointer({
      keys: '[MouseRight]',
      target: screen.getByRole('button', { name: /Read/ }),
    })
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /add 5$/ }))
    await waitFor(async () => expect((await logsOf(h.id))[0]?.count).toBe(12))
    await user.click(within(dialog).getByRole('button', { name: /reset today/i }))
    await waitFor(async () =>
      expect((await logsOf(h.id))[0]).toMatchObject({ count: 0, done: false }),
    )
  })
})

describe('count habit on a rest day', () => {
  it('shows Rest day but can still be counted, and finishing clears the rest', async () => {
    const h = await newCountHabit('Read', { target: 2, unit: 'pages' })
    await create('habitLogs', { habitId: h.id, date: todayKey(), done: false, skipped: true })
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <HabitsToday date={todayKey()} />
      </MemoryRouter>,
    )
    const row = await screen.findByRole('button', { name: /Read/ })
    expect(within(row).getByText('Rest day')).toBeInTheDocument()
    await user.click(row)
    await user.click(row)
    await waitFor(async () => {
      const logs = await logsOf(h.id)
      expect(logs).toHaveLength(1)
      expect(logs[0]).toMatchObject({ count: 2, done: true, skipped: false })
    })
    await waitFor(() => expect(within(row).queryByText('Rest day')).not.toBeInTheDocument())
  })
})

describe('HabitsPage with a count habit', () => {
  it('shows the ring button and adds on tap', async () => {
    const h = await newCountHabit()
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ToastProvider>
          <HabitsPage />
        </ToastProvider>
      </MemoryRouter>,
    )
    await user.click(await screen.findByRole('button', { name: /Read, 0 of 20 pages/ }))
    await waitFor(async () => expect((await logsOf(h.id))[0]?.count).toBe(1))
    expect(screen.getByText('Read')).toBeInTheDocument()
  })
})

describe('rest day and paused week', () => {
  it('a rest day clears a partial count', async () => {
    const h = await newCountHabit()
    const d = todayKey()
    await addHabitCount({ id: h.id, target: 20 }, d, 5)
    await setHabitSkipped(h.id, d, true, await logsOf(h.id))
    expect(await logsOf(h.id)).toEqual([
      expect.objectContaining({ skipped: true, done: false, count: 0 }),
    ])
  })
  it('reads a fully paused week as paused, not 0 of 0', () => {
    expect(weekProgressText({ count: 0, target: 0 })).toBe('Paused this week')
    expect(weekProgressText({ count: 1, target: 3 })).toBe('1 of 3 this week')
  })
})

describe('HabitForm track a number', () => {
  function renderForm(url: string) {
    return render(
      <ToastProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/habits" element={<p>list</p>} />
            <Route path="/habits/new" element={<HabitForm />} />
            <Route path="/habits/:id" element={<HabitForm />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    )
  }

  it('creates a count habit and rejects a bad target', async () => {
    const user = userEvent.setup()
    renderForm('/habits/new')
    await user.type(await screen.findByLabelText(/^name/i), 'Read')
    await user.click(screen.getByRole('switch', { name: 'Track a number' }))
    await user.type(screen.getByLabelText('Daily target'), '1')
    await user.click(screen.getByRole('button', { name: /save/i }))
    expect(await screen.findByText(/whole number from 2/)).toBeInTheDocument()
    expect(await db.habits.count()).toBe(0)
    await user.clear(screen.getByLabelText('Daily target'))
    await user.type(screen.getByLabelText('Daily target'), '20')
    await user.type(screen.getByLabelText('Unit'), 'pages')
    await user.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(async () => expect(await db.habits.count()).toBe(1))
    expect(await db.habits.toCollection().first()).toMatchObject({ target: 20, unit: 'pages' })
  })

  it('creates one habit when Save is submitted twice quickly', async () => {
    const user = userEvent.setup()
    renderForm('/habits/new')
    await user.type(await screen.findByLabelText(/^name/i), 'Stretch')
    const form = screen.getByRole('button', { name: /save/i }).closest('form') as HTMLFormElement
    fireEvent.submit(form)
    fireEvent.submit(form)
    await waitFor(async () => expect(await db.habits.count()).toBe(1))
    await new Promise((r) => setTimeout(r, 50))
    expect(await db.habits.count()).toBe(1)
  })

  it('leaves a normal habit without target or unit', async () => {
    const user = userEvent.setup()
    renderForm('/habits/new')
    await user.type(await screen.findByLabelText(/^name/i), 'Stretch')
    await user.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(async () => expect(await db.habits.count()).toBe(1))
    const row = await db.habits.toCollection().first()
    expect(row?.target).toBeUndefined()
    expect(row && 'unit' in row).toBe(false)
  })

  it('editing the target re-evaluates today only, and turning it off clears the fields', async () => {
    const h = await newCountHabit()
    const d = todayKey()
    const y = addDays(d, -1)
    await setHabitCount({ id: h.id, target: 20 }, d, 15)
    await setHabitCount({ id: h.id, target: 20 }, y, 15)
    const user = userEvent.setup()
    renderForm(`/habits/${h.id}`)
    const target = await screen.findByLabelText('Daily target')
    await user.clear(target)
    await user.type(target, '10')
    await user.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(async () => expect((await db.habits.get(h.id))?.target).toBe(10))
    await waitFor(async () =>
      expect((await logsOf(h.id)).find((l) => l.date === d)?.done).toBe(true),
    )
    expect((await logsOf(h.id)).find((l) => l.date === y)?.done).toBe(false)
  })

  it('switching tracking off removes target and unit', async () => {
    const h = await newCountHabit()
    const user = userEvent.setup()
    renderForm(`/habits/${h.id}`)
    await user.click(await screen.findByRole('switch', { name: 'Track a number' }))
    await user.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(async () => expect((await db.habits.get(h.id))?.target).toBeUndefined())
    expect((await db.habits.get(h.id))?.unit).toBeUndefined()
  })
})

describe('HabitStatsPage with a count habit', () => {
  it('shows average per day, best day and the count in the heatmap tooltip', async () => {
    const h = await newCountHabit('Read', { createdAt: Date.now() - 20 * 86_400_000 })
    const d = todayKey()
    await setHabitCount({ id: h.id, target: 20 }, d, 20)
    await setHabitCount({ id: h.id, target: 20 }, addDays(d, -1), 40)
    render(
      <MemoryRouter initialEntries={[`/habits/${h.id}/stats`]}>
        <Routes>
          <Route path="/habits/:id/stats" element={<HabitStatsPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Average per day')).toBeInTheDocument()
    expect(screen.getByText('Best day')).toBeInTheDocument()
    expect(screen.getByText('40 pages')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `${d}: 20 / 20 pages, done` })).toBeInTheDocument()
  })
})
