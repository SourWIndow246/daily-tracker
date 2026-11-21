import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { setSettings } from '@/core/settings'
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
      'Weather',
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

  describe('Cycle link', () => {
    beforeEach(async () => {
      await Promise.all(db.tables.map((t) => t.clear()))
    })
    const logs = () => {
      const el = screen.getByRole('heading', { name: 'Your logs' }).closest('section')
      if (!el) throw new Error('missing section')
      return el
    }
    it('is hidden while the cycle tracker is off', async () => {
      await setSettings({ gender: 'male' })
      renderPage()
      await screen.findByRole('heading', { name: 'Your logs' })
      expect(within(logs()).queryByRole('link', { name: /cycle/i })).toBeNull()
    })
    it('appears once the tracker is on (default for Female)', async () => {
      await setSettings({ gender: 'female' })
      renderPage()
      expect(await within(logs()).findByRole('link', { name: /cycle/i })).toHaveAttribute(
        'href',
        '/cycle',
      )
    })
  })
})
