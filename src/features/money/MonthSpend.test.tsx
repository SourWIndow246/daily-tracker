import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { Expense } from '@/core/types'
import { MonthCategories, MonthSpend } from './MonthSpend'

const spend = (date: string, amount: number, category: string): Expense => ({
  id: `${date}${category}`,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  userId: null,
  dirty: 0,
  date,
  amount,
  category,
})
const rows = [
  spend('2026-11-03', 30000, 'Food'),
  spend('2026-11-03', 10000, 'Transport'),
  spend('2026-11-04', 60000, 'Food'),
]

it('reads out a day of the month, by pointer and by keys', () => {
  render(<MonthSpend from="2026-11-01" to="2026-11-30" expenses={rows} />)
  const days = screen.getByRole('slider', { name: 'Spending by day' })
  expect(days.children).toHaveLength(30)
  fireEvent.pointerEnter(days.children[2] as Element)
  expect(days.getAttribute('aria-valuetext')).toMatch(/3 Nov.*₹400$/)
  fireEvent.keyDown(days, { key: 'ArrowRight' })
  expect(days.getAttribute('aria-valuetext')).toMatch(/4 Nov.*₹600$/)
})

it('leaves recurring bills out of the days, and says so, but not out of the total', () => {
  const rent = { ...spend('2026-11-05', 1800000, 'Bills'), recurringId: 'r' }
  render(<MonthSpend from="2026-11-01" to="2026-11-30" expenses={[...rows, rent]} />)
  expect(screen.getByText('Each day, without recurring bills')).toBeInTheDocument()
  expect(screen.getByText('₹19,000')).toBeInTheDocument()
  const days = screen.getByRole('slider', { name: 'Spending by day' })
  fireEvent.pointerEnter(days.children[4] as Element)
  expect(days.getAttribute('aria-valuetext')).toMatch(/5 Nov.*₹0$/)
})

it('lists where the money went, largest first, with its share', () => {
  render(<MonthCategories expenses={rows} />)
  expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    'Food₹900 90%',
    'Transport₹100 10%',
  ])
})

it('draws no chart for a month with nothing spent', () => {
  render(<MonthSpend from="2026-11-01" to="2026-11-30" expenses={[]} />)
  expect(screen.queryByRole('slider')).not.toBeInTheDocument()
})
