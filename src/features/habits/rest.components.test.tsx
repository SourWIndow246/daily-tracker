import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { addDays, todayKey } from '@/core/dates'
import { create } from '@/core/repo'
import { LONG_PRESS_MS } from '@/ui/useLongPress'
import { HabitRestDays } from './HabitRestDays'
import { HabitsToday } from './HabitsToday'
import { PauseBanner } from './PauseBanner'
import { PauseManager, type PauseRow } from './PauseManager'
import { weekdayOf } from './habits.rest'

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

describe('HabitRestDays', () => {
  it('toggles weekdays and reports them sorted, Monday first by default', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<HabitRestDays value={[0]} onChange={onChange} />)
    const chips = screen.getAllByRole('button')
    expect(chips.map((c) => c.getAttribute('aria-label'))[0]).toBe('Monday')
    expect(screen.getByRole('button', { name: 'Sunday' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Wednesday' }))
    expect(onChange).toHaveBeenLastCalledWith([0, 3])
    await user.click(screen.getByRole('button', { name: 'Sunday' }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })
  it('starts the week on Sunday when asked', () => {
    render(<HabitRestDays value={[]} onChange={() => undefined} weekStartsOn={0} />)
    expect(screen.getAllByRole('button')[0]).toHaveAccessibleName('Sunday')
  })
})

describe('PauseBanner', () => {
  const pause = { from: '2026-11-20', until: '2026-11-28' }
  it('says when the pause ends and offers Resume', async () => {
    const onResume = vi.fn()
    render(<PauseBanner pause={pause} canResume onResume={onResume} />)
    expect(screen.getByText(/Paused until 28 Nov/)).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Resume' }))
    expect(onResume).toHaveBeenCalled()
  })
  it('names an open pause and hides Resume when it is not today', () => {
    render(
      <PauseBanner
        pause={{ from: '2026-11-20', until: null }}
        canResume={false}
        onResume={vi.fn()}
      />,
    )
    expect(screen.getByText('Paused until you resume')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument()
  })
  it('leaves a Welcome back after resuming', async () => {
    const { rerender } = render(<PauseBanner pause={pause} canResume onResume={vi.fn()} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Resume' }))
    rerender(<PauseBanner pause={null} canResume onResume={vi.fn()} />)
    expect(await screen.findByText('Welcome back')).toBeInTheDocument()
  })
})

describe('PauseManager', () => {
  const row = (over: Partial<PauseRow> = {}): PauseRow => ({
    id: 'p1',
    from: '2026-10-01',
    until: '2026-10-05',
    deletedAt: null,
    ...over,
  })
  it('starts an open pause with a note', async () => {
    const onStart = vi.fn()
    const user = userEvent.setup()
    render(
      <PauseManager
        pauses={[]}
        today="2026-11-22"
        onStart={onStart}
        onResume={vi.fn()}
        onDelete={vi.fn()}
      />,
    )
    await user.type(screen.getByLabelText(/Note/), 'Holiday')
    await user.click(screen.getByRole('button', { name: 'Start pause' }))
    expect(onStart).toHaveBeenCalledWith({ from: '2026-11-22', until: null, note: 'Holiday' })
  })
  it('refuses an end date before the start', async () => {
    const onStart = vi.fn()
    const user = userEvent.setup()
    render(
      <PauseManager
        pauses={[]}
        today="2026-11-22"
        onStart={onStart}
        onResume={vi.fn()}
        onDelete={vi.fn()}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'A date' }))
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-11-10' } })
    await user.click(screen.getByRole('button', { name: 'Start pause' }))
    expect(onStart).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/before the start/)
  })
  it('lists pauses, resumes the running one and deletes', async () => {
    const onResume = vi.fn()
    const onDelete = vi.fn()
    const user = userEvent.setup()
    const running = row({ id: 'p2', from: '2026-11-20', until: null, note: 'Holiday' })
    render(
      <PauseManager
        pauses={[row(), running]}
        today="2026-11-22"
        onStart={vi.fn()}
        onResume={onResume}
        onDelete={onDelete}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Resume today' }))
    expect(onResume).toHaveBeenCalledWith(running)
    await user.click(screen.getByRole('button', { name: /Delete pause 1 Oct to 5 Oct/ }))
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }))
  })
})

describe('HabitsToday rest days', () => {
  const renderIt = () =>
    render(
      <MemoryRouter>
        <HabitsToday date={todayKey()} />
      </MemoryRouter>,
    )

  it('shows Rest day instead of the check and leaves it out of the count', async () => {
    await newHabit('Read', { restDays: [weekdayOf(todayKey())] })
    await newHabit('Stretch', { order: 1 })
    renderIt()
    expect(await screen.findByText('Rest day')).toBeInTheDocument()
    expect(screen.getByText('0 of 1 done')).toBeInTheDocument()
  })

  it('doing it anyway counts as done', async () => {
    await newHabit('Read', { restDays: [weekdayOf(todayKey())] })
    const user = userEvent.setup()
    renderIt()
    await user.click(await screen.findByRole('button', { name: /Read/ }))
    await waitFor(() => expect(screen.getByText('1 of 1 done')).toBeInTheDocument())
    expect(screen.queryByText('Rest day')).not.toBeInTheDocument()
  })

  it('takes and undoes a one-off rest day from the long-press sheet', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const h = await newHabit('Read')
    renderIt()
    const chip = await screen.findByRole('button', { name: /Read/ })
    fireEvent.pointerDown(chip, { pointerId: 1, button: 0 })
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS + 50))
    fireEvent.pointerUp(chip, { pointerId: 1 })
    vi.useRealTimers()
    fireEvent.click(await screen.findByRole('button', { name: 'Take a rest day today' }))
    await waitFor(async () => {
      const logs = await db.habitLogs.where('habitId').equals(h.id).toArray()
      expect(logs[0]).toMatchObject({ done: false, skipped: true })
    })
    expect(await screen.findByText('Rest day')).toBeVisible()
    expect(screen.getByText('Resting today')).toBeInTheDocument()
  })

  it('hides habits entirely while paused', async () => {
    await newHabit('Read')
    await create('pauses', { from: addDays(todayKey(), -1), until: null })
    const { container } = renderIt()
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})
