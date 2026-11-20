import { render, screen, waitFor } from '@testing-library/react'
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
})

const wrap = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  )

describe('MoneyPage', () => {
  it('shows an empty state with a clear action', async () => {
    wrap(<MoneyPage />)
    expect(await screen.findByText('Nothing spent this month')).toBeInTheDocument()
  })

  it('lists expenses and supports delete with undo', async () => {
    await create('expenses', { date: todayKey(), amount: 25000, category: 'Food', note: 'Lunch' })
    wrap(<MoneyPage />)
    expect(await screen.findByText('Lunch')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Delete Lunch expense' }))
    await waitFor(() => expect(screen.queryByText('Lunch')).toBeNull())
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Lunch')).toBeInTheDocument()
  })

  it('keeps long notes whole instead of truncating', async () => {
    const note = 'Birthday dinner with the whole family at the new place near the lake'
    await create('expenses', { date: todayKey(), amount: 25000, category: 'Food', note })
    wrap(<MoneyPage />)
    const el = await screen.findByText(note)
    expect(el.className).toContain('break-words')
    expect(el.className).not.toContain('truncate')
  })

  it('shows budget status as text', async () => {
    await create('budgets', { category: 'Food', monthlyLimit: 10000 })
    await create('expenses', { date: todayKey(), amount: 12000, category: 'Food' })
    wrap(<MoneyPage />)
    expect(await screen.findByText('Over budget')).toBeInTheDocument()
  })
})

describe('SpendToday', () => {
  it('shows today and month totals', async () => {
    await create('expenses', { date: todayKey(), amount: 12050, category: 'Food' })
    await create('budgets', { category: 'Food', monthlyLimit: 100000 })
    wrap(<SpendToday date={todayKey()} />)
    expect((await screen.findAllByText(/₹120\.50/)).length).toBeGreaterThan(0)
    expect(await screen.findByText(/of ₹1,000\.00 this month/)).toBeInTheDocument()
  })

  it('does not repeat the figure when today is the whole month', async () => {
    await create('expenses', { date: todayKey(), amount: 385900, category: 'Food' })
    wrap(<SpendToday date={todayKey()} />)
    await screen.findByText(/₹3,859/)
    expect(screen.getAllByText(/₹3,859/)).toHaveLength(1)
    expect(screen.queryByText(/this month/)).toBeNull()
  })

  it('offers a real button-link to set a monthly budget when none exists', async () => {
    wrap(<SpendToday date={todayKey()} />)
    expect(await screen.findByRole('link', { name: 'Set a monthly budget' })).toHaveAttribute(
      'href',
      '/money/budgets',
    )
    expect(screen.getByRole('link', { name: /spend/i })).toHaveAttribute('href', '/money')
  })
})
