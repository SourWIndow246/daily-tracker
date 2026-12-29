import 'fake-indexeddb/auto'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import SearchPage from '@/features/search/SearchPage'
import TasksPage from '@/features/tasks/TasksPage'
import { ToastProvider } from '@/ui/Toast'
import { LineBox } from './LineBox'

beforeEach(() => Promise.all(db.tables.map((t) => t.clear())))
const show = (ui: React.ReactNode, at = '/') =>
  render(
    <MemoryRouter initialEntries={[at]}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  )

describe('typing one line', () => {
  it('saves an amount on Enter and takes it back', async () => {
    show(<LineBox onDone={() => {}} />)
    await userEvent.type(screen.getByLabelText('Type a task or an amount'), 'chai 20{Enter}')
    await waitFor(async () => expect(await db.expenses.count()).toBe(1))
    expect((await db.expenses.toArray())[0]).toMatchObject({
      ...{ amount: 2000, category: 'Food', note: 'Chai', date: todayKey() },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect((await db.expenses.toArray())[0]?.deletedAt).not.toBeNull())
  })
  it('saves a task on Enter when the number may not be money', async () => {
    show(<LineBox onDone={() => {}} />)
    await userEvent.type(screen.getByLabelText('Type a task or an amount'), 'read chapter 5{Enter}')
    await waitFor(async () => expect((await db.tasks.toArray())[0]?.title).toBe('Read chapter 5'))
    expect(await db.expenses.count()).toBe(0)
  })
})

describe('search page', () => {
  it('finds a task and lets it be changed there', async () => {
    await create('tasks', { title: 'Call the bank', dueDate: null, priority: 2, doneAt: null })
    show(<SearchPage />)
    await userEvent.type(screen.getByLabelText('Search everything'), 'bank')
    await userEvent.click(await screen.findByRole('button', { name: /Call the bank/ }))
    const box = await screen.findByLabelText('Task')
    await userEvent.type(box, ' today')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(async () =>
      expect((await db.tasks.toArray())[0]?.title).toBe('Call the bank today'),
    )
  })
  it('says when there is nothing', async () => {
    show(<SearchPage />, '/search?q=zebra')
    expect(await screen.findByText('Nothing found for “zebra”.')).toBeInTheDocument()
  })
})

describe('late tasks', () => {
  it('all move to today, and back', async () => {
    const late = addDays(todayKey(), -3)
    const next = addDays(todayKey(), 2)
    for (const dueDate of [late, late, next])
      await create('tasks', { title: `Due ${dueDate}`, dueDate, priority: 2, doneAt: null })
    const dues = async () => (await db.tasks.toArray()).map((t) => t.dueDate).sort()
    show(<TasksPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Move all to today' }))
    await waitFor(async () => expect(await dues()).toEqual([todayKey(), todayKey(), next]))
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect(await dues()).toEqual([late, late, next]))
  })
})
