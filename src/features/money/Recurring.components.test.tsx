import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Expense } from '@/core/types'
import { ExpenseForm } from './ExpenseForm'
import { ExpenseList } from './ExpenseList'
import { RecurringForm } from './RecurringForm'
import { RecurringList } from './RecurringList'
import type { RecurringLike } from './recurring.logic'

const netflix: RecurringLike = {
  id: 'r1',
  amount: 64900,
  category: 'Fun',
  note: 'Netflix',
  dayOfMonth: 5,
  startMonth: '2026-01',
  active: true,
}
const rent: RecurringLike = {
  id: 'r2',
  amount: 1200000,
  category: 'Bills',
  dayOfMonth: 1,
  startMonth: '2026-01',
  active: false,
}
const handlers = { onAdd: vi.fn(), onEdit: vi.fn(), onToggle: vi.fn(), onDelete: vi.fn() }

describe('RecurringList', () => {
  it('shows name, amount, day, next date and the monthly total of active ones', () => {
    render(<RecurringList items={[netflix, rent]} today="2026-11-10" {...handlers} />)
    expect(screen.getByText('Netflix · ₹649 · on the 5th')).toBeInTheDocument()
    expect(screen.getByText(/Next: 5 Dec/)).toBeInTheDocument()
    expect(screen.getByText('Paused')).toBeInTheDocument()
    expect(screen.getByText('₹649 / month')).toBeInTheDocument()
  })

  it('never truncates long names', () => {
    const note = 'Annual cloud storage and backup plan for the whole family photos'
    render(<RecurringList items={[{ ...netflix, note }]} today="2026-11-10" {...handlers} />)
    const el = screen.getByText(new RegExp(note))
    expect(el.className).toContain('break-words')
    expect(el.className).not.toContain('truncate')
  })

  it('fires pause, resume, edit and delete', async () => {
    const h = { onAdd: vi.fn(), onEdit: vi.fn(), onToggle: vi.fn(), onDelete: vi.fn() }
    render(<RecurringList items={[netflix, rent]} today="2026-11-10" {...h} />)
    await userEvent.click(screen.getByRole('button', { name: 'Pause Netflix' }))
    await userEvent.click(screen.getByRole('button', { name: 'Resume Bills' }))
    await userEvent.click(screen.getByRole('button', { name: 'Edit Netflix' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete Netflix' }))
    expect(h.onToggle).toHaveBeenNthCalledWith(1, netflix)
    expect(h.onToggle).toHaveBeenNthCalledWith(2, rent)
    expect(h.onEdit).toHaveBeenCalledWith(netflix)
    expect(h.onDelete).toHaveBeenCalledWith(netflix)
  })

  it('has an empty state with an add action', async () => {
    const h = { ...handlers, onAdd: vi.fn() }
    render(<RecurringList items={[]} today="2026-11-10" {...h} />)
    await userEvent.click(screen.getByRole('button', { name: 'Add recurring' }))
    expect(h.onAdd).toHaveBeenCalled()
  })
})

describe('RecurringForm', () => {
  const cats = ['Food', 'Bills', 'Fun']
  it('submits paise, category, note and day', async () => {
    const onSubmit = vi.fn()
    render(
      <RecurringForm categories={cats} defaultDay={12} submitLabel="Save" onSubmit={onSubmit} />,
    )
    await userEvent.type(screen.getByLabelText('Name or note'), 'Rent')
    await userEvent.type(screen.getByLabelText('Amount per month (INR)'), '12000')
    await userEvent.click(screen.getByRole('button', { name: 'Bills' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith({
      amount: 1200000,
      category: 'Bills',
      note: 'Rent',
      dayOfMonth: 12,
    })
  })

  it('rejects a bad amount and a bad day', async () => {
    const onSubmit = vi.fn()
    render(
      <RecurringForm categories={cats} defaultDay={12} submitLabel="Save" onSubmit={onSubmit} />,
    )
    const day = screen.getByLabelText('Day of the month')
    await userEvent.clear(day)
    await userEvent.type(day, '32')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText(/Enter an amount above zero/)).toBeInTheDocument()
    expect(screen.getByText('Pick a day from 1 to 31.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe('ExpenseForm repeat monthly', () => {
  const base = { date: '2026-11-10', categories: ['Food'], submitLabel: 'Add' }
  it('is hidden unless allowed, and off by default', async () => {
    const onSubmit = vi.fn()
    const { rerender } = render(<ExpenseForm {...base} onSubmit={onSubmit} />)
    expect(screen.queryByRole('switch', { name: 'Repeat monthly' })).toBeNull()
    rerender(<ExpenseForm {...base} allowRepeat onSubmit={onSubmit} />)
    await userEvent.type(screen.getByLabelText('Amount (INR)'), '99')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ repeat: false }))
  })
  it('reports repeat when switched on', async () => {
    const onSubmit = vi.fn()
    render(<ExpenseForm {...base} allowRepeat onSubmit={onSubmit} />)
    await userEvent.type(screen.getByLabelText('Amount (INR)'), '99')
    await userEvent.click(screen.getByRole('switch', { name: 'Repeat monthly' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({ amount: 9900, repeat: true }),
    )
  })
})

describe('ExpenseList repeat icon', () => {
  const row = (
    over: Partial<Expense> & { recurringId?: string },
  ): Expense & { recurringId?: string } => ({
    id: 'e1',
    userId: null,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    dirty: 0,
    date: '2026-11-05',
    amount: 64900,
    category: 'Fun',
    note: 'Netflix',
    ...over,
  })
  it('marks only posted expenses and highlights fresh ones once', () => {
    render(
      <ExpenseList
        expenses={[row({ recurringId: 'r1' }), row({ id: 'e2', note: 'Chai' })]}
        highlightIds={new Set(['e1'])}
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    )
    expect(screen.getAllByRole('img', { name: 'Repeats monthly' })).toHaveLength(1)
    const netflixRow = screen.getByText('Netflix').closest('div[class*="min-h-14"]') as HTMLElement
    expect(netflixRow.className).toContain('post-highlight')
    expect(within(netflixRow).getByRole('img', { name: 'Repeats monthly' })).toBeInTheDocument()
    const chaiRow = screen.getByText('Chai').closest('div[class*="min-h-14"]') as HTMLElement
    expect(chaiRow.className).not.toContain('post-highlight')
  })
})

describe('ExpenseForm lockMonth (auto-added expense)', () => {
  const base = {
    date: '2026-12-01',
    categories: ['Rent'],
    initial: { amount: 1000000, category: 'Rent' },
    submitLabel: 'Save changes',
    editableDate: true,
    lockMonth: true,
  }
  it('limits the date to the posted month and explains why', () => {
    render(<ExpenseForm {...base} onSubmit={vi.fn()} />)
    const input = screen.getByLabelText('Date')
    expect(input).toHaveAttribute('min', '2026-12-01')
    expect(input).toHaveAttribute('max', '2026-12-31')
    expect(
      screen.getByText('Auto-added for December 2026; pick a date in that month.'),
    ).toBeInTheDocument()
  })
  it('refuses a date in another month', async () => {
    const onSubmit = vi.fn()
    render(<ExpenseForm {...base} onSubmit={onSubmit} />)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-11-30' } })
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByText('Pick a date in December 2026.')).toBeInTheDocument()
  })
  it('allows a date inside the month', async () => {
    const onSubmit = vi.fn()
    render(<ExpenseForm {...base} onSubmit={onSubmit} />)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-15' } })
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-12-15' }))
  })
})
