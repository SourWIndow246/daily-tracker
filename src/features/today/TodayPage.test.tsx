import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { addDays, todayKey } from '@/core/dates'
import { create } from '@/core/repo'
import { setSettings } from '@/core/settings'

vi.mock('@/app/registry', () => {
  const Mock = ({ date }: { date: string }) => <p>{`Widget on ${date}`}</p>
  return {
    registry: {
      todayWidgets: [
        { id: 'mock', order: 5, size: 'sm', Component: Mock },
        { id: 'habits', order: 10, size: 'lg', Component: () => <p>Habits widget</p> },
      ],
    },
  }
})

import { TodayPage } from './TodayPage'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const renderAt = (url = '/') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <TodayPage />
    </MemoryRouter>,
  )

describe('TodayPage', () => {
  it('shows a welcome card on first run, with the habit widget replaced by it', async () => {
    renderAt()
    expect(await screen.findByText(/welcome/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /add your first habit/i })).toHaveAttribute(
      'href',
      '/habits/new',
    )
    expect(screen.getByRole('link', { name: /set your name/i })).toHaveAttribute(
      'href',
      '/settings',
    )
    expect(screen.queryByText('Habits widget')).not.toBeInTheDocument()
    expect(screen.getByText(`Widget on ${todayKey()}`)).toBeInTheDocument()
  })

  it('greets by name and renders widgets in registry order once a habit exists', async () => {
    await setSettings({ name: 'Sam' })
    await create('habits', {
      name: 'Read',
      icon: 'BookOpen',
      color: 'teal',
      schedule: { kind: 'daily' },
      archived: false,
      order: 0,
    })
    renderAt()
    expect(await screen.findByRole('heading', { level: 1, name: /, Sam$/ })).toBeInTheDocument()
    expect(await screen.findByText('Habits widget')).toBeInTheDocument()
    expect(screen.queryByText(/welcome/i)).not.toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /day complete/i })).toBeInTheDocument()
  })

  it('passes the selected date to widgets and can switch days', async () => {
    const yesterday = addDays(todayKey(), -1)
    const user = userEvent.setup()
    renderAt(`/?date=${yesterday}`)
    expect(await screen.findByText(`Widget on ${yesterday}`)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /next day/i }))
    await waitFor(() => expect(screen.getByText(`Widget on ${todayKey()}`)).toBeInTheDocument())
  })
})
