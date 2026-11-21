import { render, screen, waitFor, within } from '@testing-library/react'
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
        { id: 'health-mood', order: 20, size: 'md', Component: () => <p>Mood widget</p> },
        { id: 'health-sleep', order: 30, size: 'sm', Component: () => <p>Sleep widget</p> },
        { id: 'health-water', order: 40, size: 'sm', Component: () => <p>Water widget</p> },
        { id: 'journal-today', order: 60, size: 'md', Component: () => <p>Journal widget</p> },
      ],
    },
  }
})

import { ToastProvider } from '@/ui/Toast'
import { TodayPage } from './TodayPage'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const renderAt = (url = '/') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <TodayPage />
      </ToastProvider>
    </MemoryRouter>,
  )

const habit = {
  name: 'Read',
  icon: 'BookOpen',
  color: 'teal',
  schedule: { kind: 'daily' },
  archived: false,
  order: 0,
} as const

describe('TodayPage', () => {
  it('starts the guided first run for a brand-new user', async () => {
    renderAt()
    expect(
      await screen.findByRole('heading', { name: /what should we call you/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: /welcome/i })).toBeInTheDocument()
  })

  it('does not show first run to someone who already set a name', async () => {
    await setSettings({ name: 'Sam' })
    renderAt()
    expect(await screen.findByRole('heading', { level: 1, name: /, Sam$/ })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not show first run once onboarded, and teaches the first habit instead', async () => {
    await setSettings({ onboarded: true })
    renderAt()
    expect(await screen.findByRole('link', { name: /add your first habit/i })).toHaveAttribute(
      'href',
      '/habits/new',
    )
    expect(screen.queryByText('Habits widget')).not.toBeInTheDocument()
    expect(screen.getByText(`Widget on ${todayKey()}`)).toBeInTheDocument()
  })

  it('shows widgets in bands, a checklist ring and the next step once a habit exists', async () => {
    await setSettings({ name: 'Sam' })
    await create('habits', habit)
    renderAt()
    expect(await screen.findByText('Habits widget')).toBeInTheDocument()
    expect(await screen.findByText(/0 of 5 areas done\. Next: Habits/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /show checklist/i })).toBeInTheDocument()
  })

  it('opens the checklist from the ring', async () => {
    const user = userEvent.setup()
    await setSettings({ name: 'Sam' })
    renderAt()
    await user.click(await screen.findByRole('button', { name: /show checklist/i }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent("Today's checklist")
    expect(dialog).toHaveTextContent('Mood')
    expect(dialog).toHaveTextContent('Water')
  })

  it('moves focus to the section a checklist item jumps to', async () => {
    const user = userEvent.setup()
    await setSettings({ name: 'Sam' })
    renderAt()
    await user.click(await screen.findByRole('button', { name: /show checklist/i }))
    const dialog = await screen.findByRole('dialog')
    const journal = within(dialog)
      .getAllByRole('button')
      .find((b) => /journal/i.test(b.textContent ?? ''))
    if (!journal) throw new Error('no Journal item in the checklist')
    await user.click(journal)
    await waitFor(() => expect(document.activeElement?.id).toBe('card-journal-today'))
  })

  it('passes the selected date to widgets and can switch days', async () => {
    const yesterday = addDays(todayKey(), -1)
    const user = userEvent.setup()
    await setSettings({ onboarded: true })
    renderAt(`/?date=${yesterday}`)
    expect(await screen.findByText(`Widget on ${yesterday}`)).toBeInTheDocument()
    await user.click(document.querySelector('[aria-current="date"]') as HTMLElement)
    await waitFor(() => expect(screen.getByText(`Widget on ${todayKey()}`)).toBeInTheDocument())
  })
})
