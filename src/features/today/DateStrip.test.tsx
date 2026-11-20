import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { addDays, fromKey, todayKey } from '@/core/dates'
import { DateStrip } from './DateStrip'

function Search() {
  return <output data-testid="search">{useLocation().search}</output>
}
const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <DateStrip />
      <Search />
    </MemoryRouter>,
  )
const dayName = (k: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(
    fromKey(k),
  )

describe('DateStrip', () => {
  it('marks today as selected and disables going past it', () => {
    renderAt('/')
    const today = screen.getByRole('button', { name: dayName(todayKey()) })
    expect(today).toHaveAttribute('aria-current', 'date')
    expect(today).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: dayName(addDays(todayKey(), 1)) })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument()
  })

  it('jumps to a tapped past day, and tapping today clears the param', async () => {
    const user = userEvent.setup()
    const yesterday = addDays(todayKey(), -1)
    renderAt('/')
    await user.click(screen.getByRole('button', { name: dayName(yesterday) }))
    expect(screen.getByTestId('search')).toHaveTextContent(`date=${yesterday}`)
    await user.click(screen.getByRole('button', { name: dayName(todayKey()) }))
    expect(screen.getByTestId('search').textContent).toBe('')
  })

  it('covers a long range of past days in one scrollable strip', () => {
    renderAt('/')
    expect(screen.getByRole('button', { name: dayName(addDays(todayKey(), -60)) })).toBeEnabled()
    expect(screen.getByRole('button', { name: /earlier days/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /later days/i })).toBeInTheDocument()
  })

  it('offers a Today jump once on another day, and uses it to come back', async () => {
    const user = userEvent.setup()
    renderAt(`/?date=${addDays(todayKey(), -20)}`)
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.getByTestId('search').textContent).toBe('')
    expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument()
  })
})
