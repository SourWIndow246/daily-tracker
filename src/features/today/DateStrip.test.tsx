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
/** Starts with what the button shows ("Tue 22"), so voice control can find it. */
const dayName = (k: string) => {
  const d = fromKey(k)
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', o).format(d)
  return `${part({ weekday: 'short' })} ${d.getDate()} ${part({ month: 'long' })}`
}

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

  it('is a single Tab stop: only the selected day is tabbable', () => {
    renderAt('/')
    const days = screen.getAllByRole('button').filter((b) => b.hasAttribute('data-day'))
    const tabbable = days.filter((b) => b.tabIndex === 0)
    expect(tabbable).toHaveLength(1)
    expect(tabbable[0]).toHaveAccessibleName(dayName(todayKey()))
  })

  it('moves the selection and focus with arrow keys, Home and End, never past today', async () => {
    const user = userEvent.setup()
    const today = todayKey()
    renderAt('/')
    screen.getByRole('button', { name: dayName(today) }).focus()
    await user.keyboard('{ArrowLeft}')
    const yesterday = addDays(today, -1)
    expect(screen.getByTestId('search')).toHaveTextContent(`date=${yesterday}`)
    expect(screen.getByRole('button', { name: dayName(yesterday) })).toHaveFocus()
    await user.keyboard('{PageUp}')
    expect(screen.getByTestId('search')).toHaveTextContent(`date=${addDays(yesterday, -7)}`)
    await user.keyboard('{End}')
    expect(screen.getByTestId('search').textContent).toBe('')
    await user.keyboard('{ArrowRight}')
    expect(screen.getByTestId('search').textContent).toBe('')
    expect(screen.getByRole('button', { name: dayName(today) })).toHaveFocus()
  })
})
