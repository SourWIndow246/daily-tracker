import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { addDays, todayKey } from '@/core/dates'
import { create } from '@/core/repo'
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
    const name =
      'Practise cello scales and arpeggios for forty minutes before breakfast'
    await newHabit(name)
    renderIt()
    const tile = await screen.findByRole('button', { name: new RegExp(name) })
    const label = within(tile).getByText(name)
    expect(label.textContent).toBe(name)
    expect(label.className).not.toMatch(/truncate|line-clamp|text-ellipsis/)
    expect(label.className).toMatch(/break-words/)
  })

  it('tapping a tile toggles done and the done count', async () => {
    await newHabit('Read')
    await newHabit('Stretch', { order: 1 })
    const user = userEvent.setup()
    renderIt()
    const tile = await screen.findByRole('button', { name: /Stretch/ })
    expect(tile).toHaveAttribute('aria-pressed', 'false')
    await user.click(tile)
    await waitFor(() => expect(tile).toHaveAttribute('aria-pressed', 'true'))
    expect(screen.getByText('1 of 2 done')).toBeInTheDocument()
  })
})
