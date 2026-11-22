import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { ToastProvider } from '@/ui/Toast'
import MoneyPage from './MoneyPage'
import { QuickAddExpense } from './QuickAddExpense'
import { addRecurring, runRecurringPosting } from './recurring.data'

beforeEach(async () => {
  await db.expenses.clear()
  await db.recurringExpenses.clear()
  await db.budgets.clear()
})

const wrap = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  )

describe('Money page, Recurring tab', () => {
  it('lists recurring expenses with the monthly total and lets you pause one', async () => {
    await addRecurring({ amount: 64900, category: 'Fun', note: 'Netflix', dayOfMonth: 5 })
    await addRecurring({ amount: 1200000, category: 'Bills', note: 'Rent', dayOfMonth: 1 })
    wrap(<MoneyPage />)
    await userEvent.click(await screen.findByRole('tab', { name: 'Recurring' }))
    expect(await screen.findByText('Netflix · ₹649 · on the 5th')).toBeInTheDocument()
    expect(screen.getByText('₹12,649 / month')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Pause Netflix' }))
    expect(await screen.findByText('₹12,000 / month')).toBeInTheDocument()
    expect(screen.getByText(/^Paused/)).toBeInTheDocument()
  })

  it('adds a recurring expense from the sheet', async () => {
    wrap(<MoneyPage />)
    await userEvent.click(await screen.findByRole('tab', { name: 'Recurring' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Add recurring' }))
    await userEvent.type(await screen.findByLabelText('Name or note'), 'Gym')
    await userEvent.type(screen.getByLabelText('Amount per month (INR)'), '999')
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Add recurring' }).at(-1) as HTMLElement,
    )
    await waitFor(async () => expect(await db.recurringExpenses.count()).toBe(1))
    expect(await screen.findByText(/Gym · ₹999 · on the/)).toBeInTheDocument()
  })

  it('marks posted expenses with the repeat icon', async () => {
    await addRecurring({ amount: 64900, category: 'Fun', note: 'Netflix', dayOfMonth: 1 })
    await runRecurringPosting(todayKey())
    wrap(<MoneyPage />)
    expect(await screen.findByRole('img', { name: 'Repeats monthly' })).toBeInTheDocument()
    expect(screen.getByText('Netflix')).toBeInTheDocument()
  })
})

describe('QuickAddExpense repeat monthly', () => {
  it('creates a recurring expense and one linked expense', async () => {
    wrap(<QuickAddExpense date={todayKey()} onDone={() => {}} />)
    await userEvent.type(screen.getByLabelText('Amount (INR)'), '500')
    await userEvent.click(screen.getByRole('switch', { name: 'Repeat monthly' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    await waitFor(async () => expect(await db.recurringExpenses.count()).toBe(1))
    const [rec] = await db.recurringExpenses.toArray()
    const rows = await db.expenses.toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0]?.recurringId).toBe(rec?.id)
    await runRecurringPosting(todayKey())
    expect(await db.expenses.count()).toBe(1)
  })
})
