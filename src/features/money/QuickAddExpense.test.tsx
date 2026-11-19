import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { ToastProvider } from '@/ui/Toast'
import { QuickAddExpense } from './QuickAddExpense'

beforeEach(async () => {
  await db.expenses.clear()
  await db.budgets.clear()
})

function setup(onDone = vi.fn()) {
  render(
    <ToastProvider>
      <QuickAddExpense date="2026-03-05" onDone={onDone} />
    </ToastProvider>,
  )
  return onDone
}

describe('QuickAddExpense', () => {
  it('saves an expense in paise on the given date', async () => {
    const onDone = setup()
    await userEvent.type(screen.getByLabelText('Amount (INR)'), '12.50')
    await userEvent.click(screen.getByRole('button', { name: 'Transport' }))
    await userEvent.type(screen.getByLabelText('Note'), 'Metro')
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    const rows = await db.expenses.toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      amount: 1250,
      category: 'Transport',
      note: 'Metro',
      date: '2026-03-05',
    })
  })

  it('shows an error and saves nothing for an invalid amount', async () => {
    const onDone = setup()
    await userEvent.type(screen.getByLabelText('Amount (INR)'), '-4')
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/amount/i)
    expect(onDone).not.toHaveBeenCalled()
    expect(await db.expenses.count()).toBe(0)
  })

  it('supports a new custom category', async () => {
    setup()
    await userEvent.type(screen.getByLabelText('Amount (INR)'), '40')
    await userEvent.click(screen.getByRole('button', { name: 'New category' }))
    await userEvent.type(screen.getByLabelText('Category name'), 'Pets')
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    await waitFor(async () => expect(await db.expenses.count()).toBe(1))
    expect((await db.expenses.toArray())[0]?.category).toBe('Pets')
  })
})
