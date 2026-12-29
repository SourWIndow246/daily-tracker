import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { setSettings } from '@/core/settings'
import { ThemeProvider } from '@/app/ThemeProvider'
import { ToastProvider } from '@/ui/Toast'
import { SettingsPage } from './SettingsPage'
import { SettingsSubPage } from './SettingsSubPage'

function Where() {
  const { pathname, hash } = useLocation()
  return <p data-testid="where">{pathname + hash}</p>
}

function renderAt(entry = '/settings') {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/:section" element={<SettingsSubPage />} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  )
}

const group = (name: string) => within(screen.getByRole('region', { name }))

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('Me overview', () => {
  it('is a calm list: a profile header, your logs, then one row per settings page', async () => {
    await setSettings({ name: 'Sam' })
    renderAt()
    expect(screen.getByRole('heading', { level: 1, name: 'Me' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Your logs',
      'Settings',
    ])
    const header = await screen.findByRole('link', { name: /^Sam/ })
    expect(header).toHaveAttribute('href', '/settings/profile')
    expect(header).toHaveTextContent('On this device')
    const links = group('Settings').getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/settings/profile',
      '/settings/appearance',
      '/settings/goals',
      '/settings/reminders',
      '/settings/weather',
      '/settings/lock',
      '/settings/sync',
      '/settings/data',
      '/settings/about',
    ])
    expect(links.map((a) => a.firstElementChild?.nextElementSibling?.textContent)).toEqual([
      'Profile',
      'Appearance',
      'Goals and units',
      'Reminders',
      'Weather',
      'App lock',
      'Sync and account',
      'Backup and data',
      'About',
    ])
  })

  it('shows a short current value on the right of each row', async () => {
    await setSettings({
      waterGoal: 10,
      theme: 'dark',
      accent: 'violet',
      weatherLocation: { lat: 18.52, lon: 73.86, name: 'Pune' },
    })
    renderAt()
    const s = group('Settings')
    expect(await s.findByRole('link', { name: /^Goals and units.*10 glasses/ })).toBeVisible()
    expect(s.getByRole('link', { name: /^Appearance.*Dark, Violet/ })).toBeVisible()
    expect(s.getByRole('link', { name: /^Weather.*Pune/ })).toBeVisible()
    expect(s.getByRole('link', { name: /^Sync and account.*This device only/ })).toBeVisible()
  })

  it('says Weather is Off until a place is chosen', async () => {
    renderAt()
    expect(await group('Settings').findByRole('link', { name: /^Weather.*Off/ })).toBeVisible()
  })

  it('asks for a name when there is none', async () => {
    renderAt()
    expect(await screen.findByRole('link', { name: /^Add your name/ })).toBeVisible()
  })

  it('links to Tasks, Money, Journal, Weight, Medicines and Health (which lives in Trends)', () => {
    renderAt()
    const hrefs = group('Your logs')
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual([
      '/search',
      '/tasks',
      '/money',
      '/journal',
      '/weight',
      '/meds',
      '/health',
    ])
    expect(group('Your logs').getByRole('link', { name: /^Tasks/ })).toBeVisible()
  })

  describe('Cycle link', () => {
    it('is hidden while the cycle tracker is off', async () => {
      await setSettings({ gender: 'male' })
      renderAt()
      await screen.findByRole('region', { name: 'Your logs' })
      expect(group('Your logs').queryByRole('link', { name: /cycle/i })).toBeNull()
    })
    it('appears once the tracker is on (default for Female)', async () => {
      await setSettings({ gender: 'female' })
      renderAt()
      expect(await group('Your logs').findByRole('link', { name: /cycle/i })).toHaveAttribute(
        'href',
        '/cycle',
      )
    })
  })

  it('sends the old /settings#weather address to the Weather page', async () => {
    renderAt('/settings#weather')
    expect(await screen.findByRole('heading', { level: 1, name: 'Weather' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/settings\/weather$/)
  })
})

describe('settings sub-pages', () => {
  const pages: [string, string, string][] = [
    ['profile', 'Profile', 'Your name'],
    ['appearance', 'Appearance', 'Accent colour'],
    ['goals', 'Goals and units', 'Week starts on'],
    ['reminders', 'Reminders', 'Reminders'],
    ['weather', 'Weather', 'Or search for a city'],
    ['sync', 'Sync and account', 'Account and sync'],
    ['data', 'Backup and data', 'Delete all local data'],
    ['about', 'About', 'Install and about'],
  ]
  it.each(pages)('/settings/%s shows its title and controls', (id, title, marker) => {
    renderAt(`/settings/${id}`)
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    const found =
      screen.queryAllByLabelText(marker).length +
      screen.queryAllByText(marker).length +
      screen.queryAllByRole('button', { name: marker }).length +
      screen.queryAllByRole('heading', { name: marker }).length
    expect(found).toBeGreaterThan(0)
  })

  it('has a back link to Me', async () => {
    const user = userEvent.setup()
    renderAt('/settings/appearance')
    await user.click(screen.getByRole('link', { name: /back to me/i }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/settings$/))
    expect(screen.getByRole('heading', { level: 1, name: 'Me' })).toBeInTheDocument()
  })

  it('opens a sub-page from its row and moves focus to the page title', async () => {
    const user = userEvent.setup()
    renderAt()
    await user.click(group('Settings').getByRole('link', { name: /^Appearance/ }))
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Appearance' })
    expect(h1).toHaveFocus()
  })

  it('sends an unknown page back to Me', async () => {
    renderAt('/settings/nope')
    expect(await screen.findByRole('heading', { level: 1, name: 'Me' })).toBeInTheDocument()
  })
})
