import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import { ToastProvider } from '@/ui/Toast'
import MoneyPage from './MoneyPage'
import { SpendToday } from './SpendToday'

beforeEach(async () => {
  await db.expenses.clear()
  await db.budgets.clear()
  await db.incomes.clear()
})

const wrap = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  )

describe('Income tab', () => {
  it('shows four tabs, with an empty state and a clear action', async () => {
    const user = userEvent.setup()
    wrap(<MoneyPage />)
    const names = (await screen.findAllByRole('tab')).map((t) => t.textContent)
    expect(names).toEqual(['Expenses', 'Income', 'Flow', 'Recurring'])
    await user.click(screen.getByRole('tab', { name: 'Income' }))
    expect(await screen.findByText('No income this month')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Add income' }).length).toBeGreaterThan(0)
  })

  it('adds income through the sheet and shows it with a plus sign', async () => {
    const user = userEvent.setup()
    wrap(<MoneyPage />)
    await user.click(await screen.findByRole('tab', { name: 'Income' }))
    await user.click(screen.getAllByRole('button', { name: 'Add income' }).at(0) as HTMLElement)
    const dialog = await screen.findByRole('dialog', { name: 'Add income' })
    await user.type(within(dialog).getByLabelText(/amount received/i), '45000')
    await user.type(within(dialog).getByLabelText('Note'), 'March pay')
    await user.click(within(dialog).getByRole('button', { name: 'Add income' }))
    await waitFor(async () => expect(await db.incomes.count()).toBe(1))
    expect(await db.incomes.toArray()).toMatchObject([
      { amount: 4500000, source: 'Salary', note: 'March pay' },
    ])
    expect(await screen.findByText('March pay')).toBeInTheDocument()
    expect((await screen.findAllByText('+₹45,000')).length).toBeGreaterThan(0)
  })

  it('rejects a zero amount', async () => {
    const user = userEvent.setup()
    wrap(<MoneyPage />)
    await user.click(await screen.findByRole('tab', { name: 'Income' }))
    await user.click(screen.getAllByRole('button', { name: 'Add income' }).at(0) as HTMLElement)
    const dialog = await screen.findByRole('dialog', { name: 'Add income' })
    await user.type(within(dialog).getByLabelText(/amount received/i), '0')
    await user.click(within(dialog).getByRole('button', { name: 'Add income' }))
    expect(await within(dialog).findByText(/Enter an amount above zero/)).toBeInTheDocument()
    expect(await db.incomes.count()).toBe(0)
  })

  it('edits income', async () => {
    const user = userEvent.setup()
    await create('incomes', { date: todayKey(), amount: 100000, source: 'Gift', note: 'Birthday' })
    wrap(<MoneyPage />)
    await user.click(await screen.findByRole('tab', { name: 'Income' }))
    await user.click(await screen.findByRole('button', { name: 'Edit Birthday income' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit income' })
    const amount = within(dialog).getByLabelText(/amount received/i)
    await user.clear(amount)
    await user.type(amount, '2500')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(async () => expect((await db.incomes.toArray())[0]?.amount).toBe(250000))
  })

  it('deletes with undo and keeps long text whole', async () => {
    const user = userEvent.setup()
    const note = 'Quarterly bonus paid by the company along with the festival gift voucher'
    await create('incomes', { date: todayKey(), amount: 100000, source: 'Salary', note })
    wrap(<MoneyPage />)
    await user.click(await screen.findByRole('tab', { name: 'Income' }))
    const el = await screen.findByText(note)
    expect(el.className).toContain('break-words')
    expect(el.className).not.toContain('truncate')
    await user.click(screen.getByRole('button', { name: `Delete ${note} income` }))
    await waitFor(() => expect(screen.queryByText(note)).toBeNull())
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText(note)).toBeInTheDocument()
  })
})

describe('Flow tab', () => {
  it('shows in, out and net with signs as text, and a ledger of credits and debits', async () => {
    const user = userEvent.setup()
    await create('incomes', { date: todayKey(), amount: 500000, source: 'Freelance', note: 'Logo' })
    await create('expenses', { date: todayKey(), amount: 120000, category: 'Bills', note: 'Rent' })
    wrap(<MoneyPage />)
    await user.click(await screen.findByRole('tab', { name: 'Flow' }))
    const panel = await screen.findByRole('tabpanel')
    expect(await within(panel).findByText('Money in')).toBeInTheDocument()
    await waitFor(() => {
      expect(within(panel).getAllByText('+₹5,000').length).toBeGreaterThan(0)
      expect(within(panel).getAllByText('−₹1,200').length).toBeGreaterThan(0)
      expect(within(panel).getAllByText('+₹3,800').length).toBeGreaterThan(0)
    })
    expect(within(panel).getByText('Logo')).toBeInTheDocument()
    expect(within(panel).getByText('Income · Freelance')).toBeInTheDocument()
    expect(within(panel).getByText('Expense · Bills')).toBeInTheDocument()
  })

  it('shows a negative net with a minus', async () => {
    const user = userEvent.setup()
    await create('expenses', { date: todayKey(), amount: 30000, category: 'Food' })
    wrap(<MoneyPage />)
    await user.click(await screen.findByRole('tab', { name: 'Flow' }))
    const panel = await screen.findByRole('tabpanel')
    await waitFor(() => expect(within(panel).getAllByText('−₹300').length).toBeGreaterThan(1))
    expect(within(panel).getByText('More went out than came in.')).toBeInTheDocument()
  })

  it('has an empty state', async () => {
    const user = userEvent.setup()
    wrap(<MoneyPage />)
    await user.click(await screen.findByRole('tab', { name: 'Flow' }))
    expect(await screen.findByText('No money moved this month')).toBeInTheDocument()
  })
})

describe('income never changes what was spent', () => {
  it('leaves Spent this month, budgets and Spent today untouched', async () => {
    await create('expenses', { date: todayKey(), amount: 12000, category: 'Food' })
    await create('budgets', { category: 'Food', monthlyLimit: 100000 })
    const view = wrap(<MoneyPage />)
    const spent = await screen.findByText('Spent this month')
    await waitFor(() => expect(spent.parentElement?.textContent).toContain('₹120'))
    const before = spent.parentElement?.textContent

    await create('incomes', { date: todayKey(), amount: 9999900, source: 'Salary' })
    await create('incomes', { date: todayKey(), amount: 5000, source: 'Food' })
    await waitFor(async () => expect(await db.incomes.count()).toBe(2))
    expect((await screen.findByText('Spent this month')).parentElement?.textContent).toBe(before)
    expect(screen.queryByText('Over budget')).toBeNull()
    view.unmount()

    wrap(<SpendToday date={todayKey()} />)
    expect(await screen.findByText(/of ₹1,000 this month/)).toBeInTheDocument()
    expect(screen.getAllByText(/₹120/).length).toBeGreaterThan(0)
  })
})
