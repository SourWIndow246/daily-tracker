import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Sun } from 'lucide-react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/ui/Toast'
import { setSyncStatus } from '@/core/syncStatus'
import { ErrorBoundary } from './ErrorBoundary'
import { Layout } from './Layout'
import { NotFound } from './NotFound'
import { QuickAddFab } from './QuickAddFab'
import { SyncIndicator } from './SyncIndicator'
import { buildRegistry, registry } from './registry'

function shell(path: string) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<Layout />}>
            {registry.routes.map((r) => (
              <Route key={r.path} path={r.path} element={r.element} />
            ))}
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  )
}

describe('Layout', () => {
  it('renders the active page and marks the current nav link', async () => {
    shell('/habits')
    // Feature pages are lazy-loaded, so the heading arrives asynchronously.
    expect(await screen.findByRole('heading', { level: 1, name: 'Habits' })).toBeInTheDocument()
    const current = screen.getAllByRole('link', { current: 'page' })
    expect(current.length).toBeGreaterThan(0)
    for (const link of current) expect(link).toHaveTextContent('Habits')
  })
  it('has a skip link and a main landmark', () => {
    shell('/')
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
  })
  it('puts four tabs plus More in the mobile bar and the rest behind More', async () => {
    shell('/')
    const bar = screen.getByRole('navigation', { name: 'Tabs' })
    expect(
      within(bar)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Today', 'Habits', 'Insights', 'Journal'])
    await userEvent.click(within(bar).getByRole('button', { name: 'More' }))
    const dialog = screen.getByRole('dialog', { name: 'More' })
    expect(
      within(dialog)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Tasks', 'Money', 'Health', 'Settings'])
  })
  it('shows the full navigation in the sidebar', () => {
    shell('/')
    const side = screen.getByRole('navigation', { name: 'Main' })
    expect(within(side).getAllByRole('link')).toHaveLength(8)
  })
  it('renders the 404 page for unknown routes', () => {
    shell('/nope')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
  })
})

describe('QuickAddFab', () => {
  it('opens a sheet with an empty state when nothing is registered', async () => {
    render(
      <MemoryRouter>
        <QuickAddFab actions={[]} />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Quick add' }))
    expect(screen.getByRole('dialog', { name: 'Quick add' })).toBeInTheDocument()
    expect(screen.getByText(/nothing to add yet/i)).toBeInTheDocument()
  })
  it('lists actions, opens one, and closes when it reports done', async () => {
    const r = buildRegistry([
      {
        id: 'x',
        routes: [],
        quickAdd: [
          {
            id: 'expense',
            label: 'Expense',
            icon: Sun,
            Component: ({ onDone }) => (
              <button type="button" onClick={onDone}>
                save expense
              </button>
            ),
          },
        ],
      },
    ])
    render(
      <MemoryRouter>
        <QuickAddFab actions={r.quickAdd} />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Quick add' }))
    await userEvent.click(screen.getByRole('button', { name: 'Expense' }))
    await userEvent.click(screen.getByRole('button', { name: 'save expense' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('opens with Ctrl+K', async () => {
    render(
      <MemoryRouter>
        <QuickAddFab actions={[]} />
      </MemoryRouter>,
    )
    await userEvent.keyboard('{Control>}k{/Control}')
    expect(screen.getByRole('dialog', { name: 'Quick add' })).toBeInTheDocument()
  })
})

describe('SyncIndicator', () => {
  afterEach(() => setSyncStatus({ status: 'signed-out', error: null, lastSyncedAt: null }))
  it('shows the current state as text', () => {
    render(<SyncIndicator />)
    expect(screen.getByText('Local only')).toBeInTheDocument()
    setSyncStatus({ status: 'error', error: 'boom' })
  })
  it('reacts to status changes', async () => {
    render(<SyncIndicator />)
    setSyncStatus({ status: 'syncing' })
    expect(await screen.findByText('Syncing')).toBeInTheDocument()
  })
})

describe('ErrorBoundary', () => {
  it('shows a recoverable fallback when a child throws', () => {
    const Boom = () => {
      throw new Error('kaboom')
    }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent(/something went wrong/i)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    spy.mockRestore()
  })
})
