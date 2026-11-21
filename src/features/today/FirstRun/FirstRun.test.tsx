import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { getSettings } from '@/core/settings'
import { FirstRun } from './FirstRun'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const setup = () => {
  const onDone = vi.fn()
  render(
    <MemoryRouter>
      <FirstRun onDone={onDone} />
    </MemoryRouter>,
  )
  return { onDone, user: userEvent.setup() }
}

describe('FirstRun', () => {
  it('walks name, habits, nudge, then saves name, habits and the flag', async () => {
    const { onDone, user } = setup()
    expect(screen.getByRole('heading', { name: /what should we call you/i })).toHaveFocus()
    await user.type(screen.getByLabelText(/first name/i), 'Sam{Enter}')
    expect(await screen.findByRole('heading', { name: /about you/i })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Female' }))
    expect(screen.getByRole('radio', { name: 'Female' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('heading', { name: /pick a few things/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Drink water' }))
    await user.type(screen.getByLabelText(/add your own habit/i), 'Journal{Enter}')
    expect(screen.getByRole('button', { name: /next \(2 picked\)/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /next/i }))
    await user.click(await screen.findByRole('button', { name: 'Go to Today' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    const s = await getSettings()
    expect(s.name).toBe('Sam')
    expect(s.onboarded).toBe(true)
    expect(s.gender).toBe('female')
    const habits = await db.table<{ name: string }>('habits').toArray()
    expect(habits.map((h) => h.name)).toEqual(['Drink water', 'Journal'])
  })

  it('can be skipped all the way through without creating anything', async () => {
    const { onDone, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await user.click(await screen.findByRole('button', { name: 'Skip' }))
    await user.click(await screen.findByRole('button', { name: 'Skip' }))
    await user.click(await screen.findByRole('button', { name: 'Not now' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect((await getSettings()).onboarded).toBe(true)
    expect((await getSettings()).gender).toBeNull()
    expect(await db.table('habits').count()).toBe(0)
  })

  it('shows the gender choices as a radiogroup with nothing selected and helper copy', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    const group = await screen.findByRole('radiogroup', { name: 'Gender' })
    expect(within(group).getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'Female',
      'Male',
      'Non-binary',
      'Prefer not to say',
    ])
    expect(within(group).queryByRole('radio', { checked: true })).toBeNull()
    expect(screen.getByText(/stays on this device/i)).toBeInTheDocument()
  })

  it('skipping the gender step after choosing leaves it unanswered', async () => {
    const { onDone, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await user.click(await screen.findByRole('radio', { name: 'Male' }))
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await user.click(await screen.findByRole('button', { name: 'Skip' }))
    await user.click(await screen.findByRole('button', { name: 'Not now' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect((await getSettings()).gender).toBeNull()
  })

  it('goes back a step', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await user.click(await screen.findByRole('button', { name: 'Back' }))
    expect(
      await screen.findByRole('heading', { name: /what should we call you/i }),
    ).toBeInTheDocument()
  })
})
