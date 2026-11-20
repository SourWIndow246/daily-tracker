import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ThemeProvider } from '@/app/ThemeProvider'
import { ToastProvider } from '@/ui/Toast'
import { SettingsPage } from './SettingsPage'

function renderPage() {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>
          <SettingsPage />
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  )
}

describe('Me page', () => {
  it('puts account and reminders first, then links, preferences, data and about', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Me' })).toBeInTheDocument()
    const order = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(order).toEqual([
      'Account and sync',
      'Reminders',
      'Your logs',
      'You and your app',
      'Backup and export',
      'Install and about',
    ])
  })
  it('links to Tasks, Money, Journal, Weight and Health (which lives in Trends)', () => {
    renderPage()
    const logs = screen.getByRole('heading', { name: 'Your logs' }).closest('section')
    if (!logs) throw new Error('missing section')
    const hrefs = within(logs)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['/tasks', '/money', '/journal', '/weight', '/health'])
  })
})
