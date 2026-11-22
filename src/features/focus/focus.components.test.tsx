import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Task } from '@/core/types'
import { TaskRow } from '@/features/tasks/TaskRow'
import { FocusFinish } from './FocusFinish'
import { FocusPill } from './FocusPill'
import { FocusStatsLine, TaskFocusTime } from './FocusStats'
import { FocusView } from './FocusView'
import { MIN_MS, pause, start } from './focus.timer'

const T0 = 1_700_000_000_000
const LONG = 'Draft the quarterly planning document for the whole product team and review it twice'
const handlers = () => ({
  onPause: vi.fn(),
  onResume: vi.fn(),
  onAddFive: vi.fn(),
  onStop: vi.fn(),
  onMinimise: vi.fn(),
})

describe('FocusView', () => {
  it('shows the countdown and the full task title', () => {
    const t = start({ minutes: 25, taskId: 't1', title: LONG }, T0)
    render(<FocusView timer={t} now={T0 + 5 * MIN_MS} {...handlers()} />)
    expect(screen.getByRole('dialog', { name: 'Focus timer' })).toBeInTheDocument()
    expect(screen.getByText('20:00')).toBeInTheDocument()
    expect(screen.getByText(LONG)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('About 20 minutes left')
  })

  it('pause, +5 min and stop call back; paused shows Resume', async () => {
    const h = handlers()
    const t = start({ minutes: 25 }, T0)
    const { rerender } = render(<FocusView timer={t} now={T0} {...h} />)
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add 5 minutes' }))
    await userEvent.click(screen.getByRole('button', { name: 'Stop and log time' }))
    expect(h.onPause).toHaveBeenCalledOnce()
    expect(h.onAddFive).toHaveBeenCalledOnce()
    expect(h.onStop).toHaveBeenCalledOnce()
    rerender(<FocusView timer={pause(t, T0 + MIN_MS)} now={T0 + 9 * MIN_MS} {...h} />)
    expect(screen.getByText('24:00')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(h.onResume).toHaveBeenCalledOnce()
  })

  it('Escape and the chevron minimise', async () => {
    const h = handlers()
    render(<FocusView timer={start({ minutes: 5 }, T0)} now={T0} {...h} />)
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: /Minimise/ }))
    expect(h.onMinimise).toHaveBeenCalledTimes(2)
  })

  it('makes the app behind inert while open', () => {
    const root = document.createElement('div')
    root.id = 'root'
    document.body.append(root)
    const { unmount } = render(
      <FocusView timer={start({ minutes: 5 }, T0)} now={T0} {...handlers()} />,
    )
    expect(root).toHaveAttribute('inert')
    unmount()
    expect(root).not.toHaveAttribute('inert')
    root.remove()
  })
})

describe('FocusFinish', () => {
  const base = {
    phase: 'focus' as const,
    minutes: 25,
    title: 'Write report',
    canMarkDone: true,
    breakMinutes: 5,
    onMarkDone: vi.fn(),
    onBreak: vi.fn(),
    onDone: vi.fn(),
  }

  it('celebrates the time and offers mark done and a break', async () => {
    render(<FocusFinish {...base} />)
    expect(screen.getByTestId('focus-finish-headline')).toHaveTextContent('25 min focused on')
    expect(screen.getByText('Write report')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Mark task done/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Take a 5 min break' }))
    expect(base.onMarkDone).toHaveBeenCalledOnce()
    expect(base.onBreak).toHaveBeenCalledOnce()
  })

  it('has no Mark task done for a free session', () => {
    render(<FocusFinish {...base} canMarkDone={false} title="" />)
    expect(screen.queryByRole('button', { name: /Mark task done/ })).toBeNull()
  })

  it('after a break it just says so', () => {
    render(<FocusFinish {...base} phase="break" />)
    expect(screen.getByText('Break is over')).toBeInTheDocument()
  })
})

describe('FocusPill and stats', () => {
  it('pill shows remaining time and opens from its position', async () => {
    const onOpen = vi.fn()
    const t = start({ minutes: 25, title: LONG }, T0)
    render(<FocusPill timer={t} now={T0 + 10 * MIN_MS} onOpen={onOpen} />)
    const pill = screen.getByRole('button', { name: 'Focus running. Open timer' })
    expect(pill).toHaveTextContent('15:00')
    expect(pill).toHaveTextContent(LONG)
    await userEvent.click(pill)
    expect(onOpen).toHaveBeenCalledWith({ x: expect.any(Number), y: expect.any(Number) })
  })

  it('stats line and task time', () => {
    const { container, rerender } = render(<FocusStatsLine today={50} week={200} />)
    expect(screen.getByTestId('focus-stats')).toHaveTextContent(
      'Focused today: 50 min · this week: 3 h 20 min',
    )
    rerender(<FocusStatsLine today={0} week={0} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<TaskFocusTime minutes={80} />)
    expect(container).toHaveTextContent('Focused 1 h 20 min')
  })
})

describe('TaskRow focus action', () => {
  it('shows total focused time and starts focus from the button', async () => {
    const onFocus = vi.fn()
    const task = {
      id: 't1',
      title: LONG,
      dueDate: null,
      doneAt: null,
      priority: 2,
    } as unknown as Task
    render(
      <TaskRow
        task={task}
        bucket="someday"
        onToggle={() => {}}
        focusMinutes={80}
        onFocus={onFocus}
      />,
    )
    expect(screen.getByText(/Focused 1 h 20 min/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: `Focus on ${LONG}` }))
    expect(onFocus).toHaveBeenCalledWith(task, { x: expect.any(Number), y: expect.any(Number) })
  })
})
