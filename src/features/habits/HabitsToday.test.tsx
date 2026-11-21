import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { addDays, todayKey } from '@/core/dates'
import { create } from '@/core/repo'
import { getSettings } from '@/core/settings'
import { LONG_PRESS_MS } from '@/ui/useLongPress'
import { HabitsToday } from './HabitsToday'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const newHabit = (name: string, over = {}) =>
  create('habits', {
    name,
    icon: 'BookOpen',
    color: 'teal',
    schedule: { kind: 'daily' },
    archived: false,
    order: 0,
    ...over,
  })

const renderIt = (date = todayKey()) =>
  render(
    <MemoryRouter>
      <HabitsToday date={date} />
    </MemoryRouter>,
  )

describe('HabitsToday', () => {
  it('shows an empty state with a link to add a habit', async () => {
    renderIt()
    expect(await screen.findByRole('link', { name: /add a habit/i })).toHaveAttribute(
      'href',
      '/habits/new',
    )
  })

  it('lists due habits and counts done ones', async () => {
    await newHabit('Read')
    await newHabit('Stretch', { order: 1 })
    await newHabit('Old', { archived: true, order: 2 })
    renderIt()
    expect(await screen.findByRole('button', { name: /Read/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Stretch/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Old/ })).not.toBeInTheDocument()
    expect(screen.getByText('0 of 2 done')).toBeInTheDocument()
  })

  it('toggling creates exactly one log, and toggling again updates it', async () => {
    const h = await newHabit('Read')
    const user = userEvent.setup()
    renderIt()
    const chip = await screen.findByRole('button', { name: /Read/ })
    await user.click(chip)
    await waitFor(() => expect(chip).toHaveAttribute('aria-pressed', 'true'))
    expect(screen.getByText('1 of 1 done')).toBeInTheDocument()
    let logs = await db.habitLogs.where('habitId').equals(h.id).toArray()
    expect(logs).toHaveLength(1)
    expect(logs[0]?.done).toBe(true)

    await user.click(chip)
    await waitFor(() => expect(chip).toHaveAttribute('aria-pressed', 'false'))
    logs = await db.habitLogs.where('habitId').equals(h.id).toArray()
    expect(logs).toHaveLength(1)
    expect(logs[0]?.done).toBe(false)
  })

  it('shows the streak, which updates after a check-off', async () => {
    const h = await newHabit('Read')
    await create('habitLogs', { habitId: h.id, date: addDays(todayKey(), -1), done: true })
    const user = userEvent.setup()
    renderIt()
    const chip = await screen.findByRole('button', { name: /Read/ })
    await waitFor(() => expect(chip).toHaveTextContent('1 day streak'))
    await user.click(chip)
    await waitFor(() => expect(chip).toHaveTextContent('2 day streak'))
  })

  it('logs against the selected date, not today', async () => {
    const h = await newHabit('Read')
    const yesterday = addDays(todayKey(), -1)
    await db.habits.update(h.id, { createdAt: Date.now() - 5 * 86_400_000 })
    const user = userEvent.setup()
    renderIt(yesterday)
    await user.click(await screen.findByRole('button', { name: /Read/ }))
    await waitFor(async () =>
      expect(await db.habitLogs.where('habitId').equals(h.id).first()).toMatchObject({
        date: yesterday,
      }),
    )
  })

  it('renders a very long habit name in full, never truncated', async () => {
    const name = 'Practise cello scales and arpeggios for forty minutes before breakfast'
    await newHabit(name)
    renderIt()
    const row = await screen.findByRole('button', { name: new RegExp(name) })
    const label = within(row).getByText(name)
    expect(label.textContent).toBe(name)
    expect(label.className).not.toMatch(/truncate|line-clamp|text-ellipsis/)
    expect(label.className).toMatch(/break-words/)
  })

  it('tapping a row toggles done and the done count', async () => {
    await newHabit('Read')
    await newHabit('Stretch', { order: 1 })
    const user = userEvent.setup()
    renderIt()
    const row = await screen.findByRole('button', { name: /Stretch/ })
    expect(row).toHaveAttribute('aria-pressed', 'false')
    await user.click(row)
    await waitFor(() => expect(row).toHaveAttribute('aria-pressed', 'true'))
    expect(screen.getByText('1 of 2 done')).toBeInTheDocument()
  })
})

describe('HabitsToday rows', () => {
  it('is a compact list row with a 44px check and the streak, not a tile', async () => {
    const h = await newHabit('Read 20 pages')
    await create('habitLogs', { habitId: h.id, date: addDays(todayKey(), -1), done: true })
    renderIt()
    const row = await screen.findByRole('button', { name: /Read 20 pages/ })
    expect(row.className).toMatch(/min-h-14/)
    expect(row.className).not.toMatch(/aspect-square/)
    await waitFor(() => expect(row).toHaveTextContent('1 day streak'))
    expect(row.querySelector('.size-11')).not.toBeNull()
  })
})

describe('HabitsToday quick-action menu', () => {
  afterEach(() => vi.useRealTimers())

  it('long-press opens the menu without toggling; Undo clears a logged habit', async () => {
    const h = await newHabit('Read')
    await create('habitLogs', { habitId: h.id, date: todayKey(), done: true })
    renderIt()
    const tile = await screen.findByRole('button', { name: /Read/ })
    await waitFor(() => expect(tile).toHaveAttribute('aria-pressed', 'true'))
    vi.useFakeTimers({ shouldAdvanceTime: true })
    fireEvent.pointerDown(tile, { pointerType: 'touch', clientX: 5, clientY: 5, button: 0 })
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS))
    fireEvent.pointerUp(tile)
    fireEvent.click(tile)
    vi.useRealTimers()
    const dialog = await screen.findByRole('dialog', { name: 'Read' })
    expect(tile).toHaveAttribute('aria-pressed', 'true') // the hold did not toggle it
    expect(within(dialog).getByRole('link', { name: 'Edit habit' })).toHaveAttribute(
      'href',
      `/habits/${h.id}`,
    )
    await userEvent.setup().click(within(dialog).getByRole('button', { name: "Undo today's log" }))
    await waitFor(() => expect(tile).toHaveAttribute('aria-pressed', 'false'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(tile).toHaveFocus())
  })

  it('a quick tap does not open the menu', async () => {
    await newHabit('Read')
    const user = userEvent.setup()
    renderIt()
    await user.click(await screen.findByRole('button', { name: /Read/ }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('offers no Undo for a habit that is not logged, and has no note or skip', async () => {
    await newHabit('Read')
    renderIt()
    fireEvent.contextMenu(await screen.findByRole('button', { name: /Read/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Read' })
    expect(within(dialog).queryByRole('button', { name: /undo/i })).not.toBeInTheDocument()
    expect(within(dialog).queryByText(/note|skip/i)).not.toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'Edit habit' })).toBeInTheDocument()
  })

  it('keyboard route: the More actions button opens the same menu, Edit navigates', async () => {
    await newHabit('Read')
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<HabitsToday date={todayKey()} />} />
          <Route path="/habits/:id" element={<p>edit page</p>} />
        </Routes>
      </MemoryRouter>,
    )
    await user.click(await screen.findByRole('button', { name: 'More actions' }))
    await user.click(await screen.findByRole('link', { name: 'Edit habit' }))
    expect(await screen.findByText('edit page')).toBeInTheDocument()
  })
})

describe('HabitsToday collapse', () => {
  const seed = async (n: number) => {
    for (let i = 0; i < n; i++) await newHabit(`Habit ${i + 1}`, { order: i })
  }
  const rows = () => screen.getAllByRole('button', { name: /^Habit \d/, pressed: false })

  it('hides the control with three habits or fewer', async () => {
    await seed(3)
    renderIt()
    await screen.findByRole('button', { name: /Habit 1/ })
    expect(screen.queryByRole('button', { name: /show (all|fewer)/i })).not.toBeInTheDocument()
  })

  it('is expanded by default, collapses to the first three with a count, and expands again', async () => {
    await seed(5)
    const user = userEvent.setup()
    renderIt()
    await screen.findByRole('button', { name: /Habit 1/ })
    expect(rows()).toHaveLength(5)
    const toggle = screen.getByRole('button', { name: 'Show fewer' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveAttribute('aria-controls')
    await user.click(toggle)
    const showAll = await screen.findByRole('button', { name: 'Show all 5 habits' })
    expect(showAll).toHaveAttribute('aria-expanded', 'false')
    expect(showAll).toHaveTextContent('Show all 5')
    expect(rows().map((t) => t.textContent)).toEqual([
      expect.stringContaining('Habit 1'),
      expect.stringContaining('Habit 2'),
      expect.stringContaining('Habit 3'),
    ])
    expect(screen.getByText('0 of 5 done')).toBeInTheDocument()
    await user.click(showAll)
    await waitFor(() => expect(rows()).toHaveLength(5))
  })

  it('remembers the choice across restarts (stored in settings)', async () => {
    await seed(5)
    const user = userEvent.setup()
    const first = renderIt()
    await user.click(await screen.findByRole('button', { name: 'Show fewer' }))
    await waitFor(async () => expect((await getSettings()).habitsCollapsed).toBe(true))
    first.unmount()
    renderIt()
    expect(await screen.findByRole('button', { name: 'Show all 5 habits' })).toBeInTheDocument()
    expect(rows()).toHaveLength(3)
  })

  it('keeps the original order and long-press works on a revealed row', async () => {
    await seed(3)
    renderIt()
    await screen.findByRole('button', { name: /Habit 1/ })
    expect(rows().map((t) => t.textContent?.match(/Habit \d/)?.[0])).toEqual([
      'Habit 1',
      'Habit 2',
      'Habit 3',
    ])
    fireEvent.contextMenu(screen.getByRole('button', { name: /Habit 3/ }))
    expect(await screen.findByRole('dialog', { name: 'Habit 3' })).toBeInTheDocument()
  })
})
