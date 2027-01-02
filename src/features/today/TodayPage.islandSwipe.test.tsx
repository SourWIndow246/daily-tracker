import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { setSettings } from '@/core/settings'

vi.mock('@/app/registry', () => ({ registry: { todayWidgets: [] } }))

import { ToastProvider } from '@/ui/Toast'
import { TodayPage } from './TodayPage'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await setSettings({ name: 'Sam' })
})

const swipeRight = (from: Element) => {
  const touch = { pointerId: 1, pointerType: 'touch' }
  fireEvent.pointerDown(from, { ...touch, clientX: 40, clientY: 100 })
  fireEvent.pointerUp(from, { ...touch, clientX: 260, clientY: 104 })
}

describe('TodayPage swipe versus the sky island', () => {
  it('still goes to the previous day on a swipe elsewhere on the page', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <TodayPage />
        </ToastProvider>
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText('Past day')).not.toBeInTheDocument()
    swipeRight(screen.getByRole('button', { name: 'Edit Today' }))
    expect(await screen.findByText('Past day')).toBeInTheDocument()
  })

  it('ignores a drag that starts inside the island: it scrubs the sky, never the day', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <TodayPage />
        </ToastProvider>
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { level: 1 })
    swipeRight(screen.getByTestId('date-island'))
    expect(screen.queryByText('Past day')).not.toBeInTheDocument()
  })
})
