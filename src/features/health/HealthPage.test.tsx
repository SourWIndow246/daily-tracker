import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import { todayKey } from '@/core/dates'
import { ToastProvider } from '@/ui/Toast'
import HealthPage from './HealthPage'

const renderPage = () =>
  render(
    <MemoryRouter>
      <ToastProvider>
        <HealthPage />
      </ToastProvider>
    </MemoryRouter>,
  )

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('HealthPage', () => {
  it('shows an empty state with an action on the mood tab', async () => {
    renderPage()
    expect(await screen.findByText('No mood logged yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: "Log today's mood" })).toBeInTheDocument()
  })

  it('lists a workout, deletes it and restores it with Undo', async () => {
    const user = userEvent.setup()
    await create('workouts', { date: todayKey(), type: 'Run', minutes: 30, intensity: 2 })
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Workouts' }))
    expect(await screen.findByText(/Run, 30 min/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Delete/ }))
    await screen.findByText('Entry deleted')
    await waitFor(() => expect(screen.queryByText(/Run, 30 min/)).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText(/Run, 30 min/)).toBeInTheDocument()
  }, 20_000) // first run transforms the lazy Recharts bundle
})
