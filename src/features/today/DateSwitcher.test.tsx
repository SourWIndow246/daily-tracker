import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { addDays, todayKey } from '@/core/dates'
import { DateSwitcher } from './DateSwitcher'

function Search() {
  return <output data-testid="search">{useLocation().search}</output>
}
const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <DateSwitcher />
      <Search />
    </MemoryRouter>,
  )

describe('DateSwitcher', () => {
  it('blocks going into the future', () => {
    renderAt('/')
    expect(screen.getByRole('button', { name: /next day/i })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /^today$/i })).not.toBeInTheDocument()
  })

  it('goes back a day, then offers Today to reset', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await user.click(screen.getByRole('button', { name: /previous day/i }))
    expect(screen.getByTestId('search')).toHaveTextContent(`date=${addDays(todayKey(), -1)}`)
    expect(screen.getByRole('button', { name: /next day/i })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: /^today$/i }))
    expect(screen.getByTestId('search')).toHaveTextContent('')
  })

  it('next from yesterday returns to today', async () => {
    const user = userEvent.setup()
    renderAt(`/?date=${addDays(todayKey(), -1)}`)
    await user.click(screen.getByRole('button', { name: /next day/i }))
    expect(screen.getByTestId('search').textContent).toBe('')
  })
})
