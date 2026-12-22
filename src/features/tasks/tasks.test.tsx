import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import { ToastProvider } from '@/ui/Toast'
import { QuickAddTask } from './QuickAddTask'
import TasksPage from './TasksPage'
import { TasksToday } from './TasksToday'

beforeEach(async () => {
  await db.tasks.clear()
})

const wrap = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  )

describe('QuickAddTask', () => {
  it('requires a title', async () => {
    wrap(<QuickAddTask onDone={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Add task' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/title/i)
    expect(await db.tasks.count()).toBe(0)
  })

  it('creates a task due tomorrow with high priority', async () => {
    wrap(<QuickAddTask onDone={() => {}} />)
    await userEvent.type(screen.getByLabelText('Task'), 'Book flights')
    await userEvent.click(screen.getByRole('button', { name: 'Tomorrow' }))
    await userEvent.click(screen.getByRole('radio', { name: /High/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Add task' }))
    await waitFor(async () => expect(await db.tasks.count()).toBe(1))
    expect((await db.tasks.toArray())[0]).toMatchObject({
      title: 'Book flights',
      dueDate: addDays(todayKey(), 1),
      priority: 3,
      doneAt: null,
    })
  })

  it('limits the title to 140 characters', async () => {
    wrap(<QuickAddTask onDone={() => {}} />)
    const input = screen.getByLabelText('Task')
    await userEvent.click(input)
    await userEvent.paste('a'.repeat(200))
    expect((input as HTMLInputElement).value).toHaveLength(140)
  })
})

describe('TasksToday add', () => {
  it('creates one task when Add is submitted twice quickly', async () => {
    wrap(<TasksToday date={todayKey()} />)
    await userEvent.click(await screen.findByRole('button', { name: /add task/i }))
    await userEvent.type(screen.getByLabelText('Add a task for today'), 'Call mum')
    const form = screen.getByLabelText('Add a task for today').closest('form') as HTMLFormElement
    fireEvent.submit(form)
    fireEvent.submit(form)
    await waitFor(async () => expect(await db.tasks.count()).toBe(1))
    await new Promise((r) => setTimeout(r, 50))
    expect(await db.tasks.count()).toBe(1)
  })
})

describe('TasksToday', () => {
  it('shows overdue and today tasks, not upcoming ones, and completes on tick', async () => {
    const today = todayKey()
    await create('tasks', {
      title: 'Old thing',
      dueDate: addDays(today, -2),
      priority: 2,
      doneAt: null,
    })
    await create('tasks', { title: 'Now thing', dueDate: today, priority: 2, doneAt: null })
    await create('tasks', {
      title: 'Later thing',
      dueDate: addDays(today, 3),
      priority: 2,
      doneAt: null,
    })
    wrap(<TasksToday date={today} />)
    expect(await screen.findByText('Old thing')).toBeInTheDocument()
    expect(screen.getByText('Now thing')).toBeInTheDocument()
    expect(screen.queryByText('Later thing')).toBeNull()
    await userEvent.click(screen.getByRole('checkbox', { name: /Now thing/ }))
    await waitFor(async () => {
      const row = (await db.tasks.toArray()).find((t) => t.title === 'Now thing')
      expect(row?.doneAt).not.toBeNull()
    })
  })

  it('adds a task for the day from the inline input', async () => {
    wrap(<TasksToday date={todayKey()} />)
    expect(screen.queryByLabelText('Add a task for today')).toBeNull()
    await userEvent.click(await screen.findByRole('button', { name: 'Add task' }))
    const input = await screen.findByLabelText('Add a task for today')
    await waitFor(() => expect(input).toHaveFocus())
    await userEvent.type(input, 'Call mum{Enter}')
    await waitFor(async () => expect(await db.tasks.count()).toBe(1))
    expect((await db.tasks.toArray())[0]?.dueDate).toBe(todayKey())
    await waitFor(() => expect(screen.queryByLabelText('Add a task for today')).toBeNull())
  })

  it('collapses the input again when it is left empty', async () => {
    wrap(<TasksToday date={todayKey()} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Add task' }))
    await screen.findByLabelText('Add a task for today')
    await userEvent.tab()
    await userEvent.tab()
    await waitFor(() => expect(screen.queryByLabelText('Add a task for today')).toBeNull())
  })
})

describe('TasksPage', () => {
  it('groups by bucket and supports delete with undo', async () => {
    const today = todayKey()
    await create('tasks', {
      title: 'Late one',
      dueDate: addDays(today, -1),
      priority: 2,
      doneAt: null,
    })
    await create('tasks', { title: 'Whenever', dueDate: null, priority: 1, doneAt: null })
    wrap(<TasksPage />)
    expect(await screen.findByRole('heading', { name: /Overdue/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Someday/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Delete Whenever' }))
    await waitFor(() => expect(screen.queryByText('Whenever')).toBeNull())
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Whenever')).toBeInTheDocument()
  })

  it('moves a completed task into the Done section', async () => {
    await create('tasks', { title: 'Pay rent', dueDate: todayKey(), priority: 2, doneAt: null })
    wrap(<TasksPage />)
    expect(await screen.findByRole('heading', { name: /^Today/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: /Pay rent/ }))
    expect(await screen.findByRole('heading', { name: /^Done/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('heading', { name: /^Today/ })).toBeNull())
    expect(screen.getByRole('checkbox', { name: /Pay rent/ })).toBeChecked()
  })

  it('offers to clear tasks done more than 30 days ago', async () => {
    await create('tasks', {
      title: 'Ancient',
      dueDate: null,
      priority: 2,
      doneAt: Date.now() - 45 * 86_400_000,
    })
    wrap(<TasksPage />)
    await userEvent.click(
      await screen.findByRole('button', { name: /Clear done older than 30 days/ }),
    )
    await waitFor(() => expect(screen.queryByText('Ancient')).toBeNull())
  })

  it('shows an empty state with an action', async () => {
    wrap(<TasksPage />)
    expect(await screen.findByText('No tasks yet')).toBeInTheDocument()
  })
})
