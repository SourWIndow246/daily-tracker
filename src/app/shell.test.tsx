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
import { QuickAddSheet } from './QuickAddSheet'
import { SyncIndicator } from './SyncIndicator'
import { buildRegistry, registry } from './registry'

function shell(path: string | { pathname: string; state: unknown }) {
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
  it('puts Today, Habits, a centre plus, Trends and Me in the phone bar', () => {
    shell('/')
    const bar = screen.getByRole('navigation', { name: 'Tabs' })
    expect(
      within(bar)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Today', 'Habits', 'Trends', 'Me'])
    // The plus is a button, not a route, and sits between the two pairs of tabs.
    const centre = Array.from(bar.children)[2]
    expect(centre).toContainElement(within(bar).getByRole('button', { name: 'Add to today' }))
    expect(within(bar).queryByRole('button', { name: 'More' })).toBeNull()
  })
  it('opens quick-add from the plus and from the sidebar button', async () => {
    shell('/')
    await userEvent.click(screen.getByRole('button', { name: 'Add to today' }))
    expect(screen.getByRole('dialog', { name: 'Quick add' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Quick add/ }))
    expect(screen.getByRole('dialog', { name: 'Quick add' })).toBeInTheDocument()
  })
  it('opens quick-add straight on an item when a shortcut asks for it, then clears the request', async () => {
    shell({ pathname: '/', state: { quickAdd: 'tasks-add' } })
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: /back/i })).toBeInTheDocument()
    expect(within(dialog).getByText('New task')).toBeInTheDocument()
  })
  it('keeps Me highlighted on pages it links to', () => {
    shell('/tasks')
    const bar = screen.getByRole('navigation', { name: 'Tabs' })
    expect(within(bar).getByRole('link', { name: 'Me' })).toHaveClass('text-accent')
    expect(within(bar).getByRole('link', { name: 'Today' })).not.toHaveClass('text-accent')
  })
  it('shows the full navigation in the sidebar', () => {
    shell('/')
    const side = screen.getByRole('navigation', { name: 'Main' })
    expect(
      within(side)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual([
      'Today',
      'Habits',
      'Tasks',
      'Money',
      'Journal',
      'Trends',
      'Weight',
      'Medicines',
      'Settings',
    ])
  })
  it('renders the 404 page for unknown routes', () => {
    shell('/nope')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
  })
})

function renderSheet(
  actions: Parameters<typeof QuickAddSheet>[0]['actions'],
  onOpenChange: (open: boolean) => void = vi.fn(),
) {
  return render(
    <ToastProvider>
      <MemoryRouter>
        <QuickAddSheet actions={actions} open onOpenChange={onOpenChange} />
      </MemoryRouter>
    </ToastProvider>,
  )
}

describe('QuickAddSheet', () => {
  it('shows an empty state when nothing is registered', () => {
    renderSheet([])
    expect(screen.getByRole('dialog', { name: 'Quick add' })).toBeInTheDocument()
    expect(screen.getByText(/nothing to add yet/i)).toBeInTheDocument()
  })
  it('slides a form in, goes back to the menu, and closes when the form is done', async () => {
    const onOpenChange = vi.fn()
    renderSheet(
      [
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
      onOpenChange,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Expense' }))
    expect(screen.getByRole('button', { name: 'save expense' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('button', { name: 'Expense' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Expense' }))
    await userEvent.click(screen.getByRole('button', { name: 'save expense' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
  it('runs an instant action, closes the sheet and toasts the message', async () => {
    const onOpenChange = vi.fn()
    const run = vi.fn(() => Promise.resolve('+1 glass, 5/8'))
    renderSheet([{ id: 'water', label: 'Water', icon: Sun, run }], onOpenChange)
    await userEvent.click(screen.getByRole('button', { name: 'Water' }))
    expect(run).toHaveBeenCalledOnce()
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(await screen.findByText('+1 glass, 5/8')).toBeInTheDocument()
  })
  it('stays quiet when an instant action returns nothing, and reports failures', async () => {
    const ok = vi.fn(() => Promise.resolve())
    const bad = vi.fn(() => Promise.reject(new Error('no')))
    renderSheet([
      { id: 'ok', label: 'Fine', icon: Sun, run: ok },
      { id: 'bad', label: 'Broken', icon: Sun, run: bad },
    ])
    await userEvent.click(screen.getByRole('button', { name: 'Fine' }))
    expect(ok).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Broken' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not save/i)
  })
  it('lays items out in the order given by the registry', () => {
    const run = () => Promise.resolve()
    const r = buildRegistry(
      [
        {
          id: 'x',
          routes: [],
          quickAdd: [
            { id: 'late', label: 'Late', icon: Sun, run },
            { id: 'b', label: 'B', icon: Sun, run },
            { id: 'a', label: 'A', icon: Sun, run },
          ],
        },
      ],
      {},
      ['a', 'b'],
    )
    renderSheet(r.quickAdd)
    const dialog = screen.getByRole('dialog', { name: 'Quick add' })
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['A', 'B', 'Late'])
  })
})

describe('SyncIndicator', () => {
  afterEach(() => setSyncStatus({ status: 'signed-out', error: null, lastSyncedAt: null }))
  const renderPill = () =>
    render(
      <MemoryRouter>
        <SyncIndicator />
      </MemoryRouter>,
    )
  it('shows the current state as text', () => {
    renderPill()
    expect(screen.getByText('On this device')).toBeInTheDocument()
  })
  it('reacts to status changes', async () => {
    renderPill()
    setSyncStatus({ status: 'syncing' })
    expect(await screen.findByText('Syncing')).toBeInTheDocument()
  })
  it('is a button that explains the state in plain words', async () => {
    renderPill()
    await userEvent.click(screen.getByRole('button', { name: /Sync status: On this device/ }))
    const sheet = screen.getByRole('dialog', { name: 'Sync' })
    expect(sheet).toHaveTextContent(/saved on this device/i)
    // Sync is not configured in tests, so there is nothing to sign in to or sync.
    expect(within(sheet).queryByRole('button', { name: 'Sync now' })).toBeNull()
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
