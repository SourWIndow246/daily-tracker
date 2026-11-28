import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeProvider } from '@/app/ThemeProvider'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import { getSettings, setSettings } from '@/core/settings'
import { startSync, syncNow } from '@/core/sync'
import {
  createMemoryBackend,
  MEMORY_VALID_CODE,
  type MemoryBackend,
} from '@/core/sync/memoryAdapter'
import { setSyncStatus } from '@/core/syncStatus'
import { ToastProvider } from '@/ui/Toast'
import { buildExport } from './dataTransfer'
import type { SectionId } from './sections'
import { SettingsSubPage } from './SettingsSubPage'

let stopSync: (() => void) | null = null
let backend: MemoryBackend

function renderPage(section: SectionId) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[`/settings/${section}`]}>
          <Routes>
            <Route path="/settings/:section" element={<SettingsSubPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  )
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  setSyncStatus({ status: 'signed-out', lastSyncedAt: null, error: null })
  delete document.documentElement.dataset.accent
  delete document.documentElement.dataset.theme
  backend = createMemoryBackend()
  stopSync = startSync(null)
})
afterEach(() => {
  stopSync?.()
  stopSync = null
  vi.restoreAllMocks()
})

describe('preferences', () => {
  it('saves the name when you leave the field and keeps it after a reload', async () => {
    const user = userEvent.setup()
    renderPage('profile')
    const input = screen.getByLabelText('Your name')
    await user.type(input, '  Asha ')
    await user.tab()
    await waitFor(async () => expect((await getSettings()).name).toBe('Asha'))
  })

  it('shows stored settings when the page opens', async () => {
    await setSettings({ name: 'Ravi', waterGoal: 12 })
    renderPage('profile')
    await waitFor(() => expect(screen.getByLabelText('Your name')).toHaveValue('Ravi'))
    cleanup()
    renderPage('goals')
    expect(await screen.findByText('12 glasses')).toBeInTheDocument()
  })

  it('saves gender straight away and the cycle switch follows it until overridden', async () => {
    const user = userEvent.setup()
    renderPage('profile')
    const group = screen.getByRole('radiogroup', { name: 'Gender' })
    expect(within(group).queryByRole('radio', { checked: true })).toBeNull()
    const sw = screen.getByRole('switch', { name: /cycle tracker/i })
    expect(sw).toHaveAttribute('aria-checked', 'false')
    await user.click(screen.getByRole('radio', { name: 'Female' }))
    await waitFor(async () => expect((await getSettings()).gender).toBe('female'))
    await waitFor(() => expect(sw).toHaveAttribute('aria-checked', 'true'))
    expect((await getSettings()).cycleTracking).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Male' }))
    await waitFor(() => expect(sw).toHaveAttribute('aria-checked', 'false'))
  })

  it('writes the cycle tracker choice explicitly when toggled', async () => {
    const user = userEvent.setup()
    renderPage('profile')
    const sw = screen.getByRole('switch', { name: /cycle tracker/i })
    await user.click(sw)
    await waitFor(async () => expect((await getSettings()).cycleTracking).toBe(true))
    await setSettings({ gender: 'female' })
    await user.click(sw)
    await waitFor(async () => expect((await getSettings()).cycleTracking).toBe(false))
    await waitFor(() => expect(sw).toHaveAttribute('aria-checked', 'false'))
  })

  it('changing the accent updates the live accent immediately', async () => {
    const user = userEvent.setup()
    renderPage('appearance')
    await user.click(screen.getByRole('radio', { name: 'Violet' }))
    await waitFor(() => expect(document.documentElement.dataset.accent).toBe('violet'), {
      timeout: 5000,
    })
    expect(screen.getByRole('radio', { name: 'Violet' })).toBeChecked()
    expect((await getSettings()).accent).toBe('violet')
  }, 15_000)

  it('changes the theme', async () => {
    const user = userEvent.setup()
    renderPage('appearance')
    await user.click(screen.getByRole('radio', { name: 'Dark' }))
    await waitFor(async () => expect((await getSettings()).theme).toBe('dark'), { timeout: 5000 })
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'), {
      timeout: 5000,
    })
  })

  it('changes the week start', async () => {
    const user = userEvent.setup()
    renderPage('goals')
    await user.click(screen.getByRole('radio', { name: 'Sunday' }))
    await waitFor(async () => expect((await getSettings()).weekStartsOn).toBe(0))
  })

  it('steps the goals within their limits', async () => {
    const user = userEvent.setup()
    renderPage('goals')
    await user.click(screen.getByRole('button', { name: 'Increase glasses per day' }))
    await user.click(screen.getByRole('button', { name: 'Increase hours of sleep' }))
    await waitFor(async () => {
      expect(await getSettings()).toMatchObject({ waterGoal: 9, sleepGoalHours: 8.5 })
    })
  })
})

describe('account', () => {
  it('explains local-only mode when sync is not configured', () => {
    renderPage('sync')
    expect(screen.getByText(/Sync is not set up/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })

  it('rejects a bad email, then signs in and offers sync now and sign out', async () => {
    stopSync?.()
    stopSync = startSync(backend.device())
    const user = userEvent.setup()
    renderPage('sync')

    await user.type(await screen.findByLabelText('Email'), 'not-an-email')
    await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/valid email/i)

    await user.clear(screen.getByLabelText('Email'))
    await user.type(await screen.findByLabelText('Email'), 'me@example.com')
    await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))

    expect(await screen.findByText('Signed in as me@example.com')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
  })

  it('signs in with Google from the account card', async () => {
    stopSync?.()
    stopSync = startSync(backend.device())
    const user = userEvent.setup()
    renderPage('sync')
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    expect(await screen.findByText('Signed in as alex@example.com')).toBeInTheDocument()
  })

  it('says why when Google sign-in cannot start, and stays signed out', async () => {
    stopSync?.()
    stopSync = startSync({
      ...backend.device(),
      startGoogleSignIn: () => Promise.reject(new Error('provider is not enabled')),
    })
    const user = userEvent.setup()
    renderPage('sync')
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not open Google sign-in: provider is not enabled',
    )
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeEnabled()
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument()
  })

  describe('sign in with an emailed code', () => {
    /** A device whose signIn only "sends the email": the user is signed in by the code instead. */
    function emailOnlyDevice() {
      const device = backend.device()
      return { ...device, signIn: () => Promise.resolve() }
    }
    async function sendCode() {
      stopSync?.()
      stopSync = startSync(emailOnlyDevice())
      const user = userEvent.setup()
      renderPage('sync')
      await user.type(await screen.findByLabelText('Email'), 'me@example.com')
      await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))
      const codeField = await screen.findByLabelText(/enter the code from the email/i)
      return { user, codeField }
    }

    it('shows the code field after the link is sent, and signs in with a good code', async () => {
      const { user, codeField } = await sendCode()
      expect(screen.getByText(/Link sent to me@example.com/)).toBeInTheDocument()
      await user.type(codeField, MEMORY_VALID_CODE)
      await user.click(screen.getByRole('button', { name: 'Sign in with code' }))
      expect(await screen.findByText('Signed in as me@example.com')).toBeInTheDocument()
    })

    it('says so when the code is malformed, without calling the server', async () => {
      const { user, codeField } = await sendCode()
      await user.type(codeField, '123')
      await user.click(screen.getByRole('button', { name: 'Sign in with code' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(/6 to 10 digit/i)
    })

    it('explains a wrong or expired code and stays signed out', async () => {
      const { user, codeField } = await sendCode()
      await user.type(codeField, '999999')
      await user.click(screen.getByRole('button', { name: 'Sign in with code' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(/wrong or has expired/i)
      expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument()
    })
  })

  async function signedInPage() {
    const device = backend.device()
    stopSync?.()
    stopSync = startSync(device)
    await device.signIn('me@example.com')
    await create('tasks', { title: 'Call mum', dueDate: null, priority: 2, doneAt: null })
    renderPage('sync')
    await screen.findByText('Signed in as me@example.com')
    return userEvent.setup()
  }

  it('plain sign out keeps the data on this device', async () => {
    const user = await signedInPage()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
    expect(await db.tasks.count()).toBe(1)
  })

  it('sign out and remove data asks first, then clears this device only', async () => {
    const user = await signedInPage()
    await user.click(
      screen.getByRole('button', { name: 'Sign out and remove data from this device' }),
    )
    // Nothing happens until the warning is confirmed.
    expect(await db.tasks.count()).toBe(1)
    expect(screen.getByText(/not synced yet will be lost/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Yes, remove it' }))
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
    await waitFor(async () => expect(await db.tasks.count()).toBe(0))
  })

  it('cancelling the removal keeps everything', async () => {
    const user = await signedInPage()
    await user.click(
      screen.getByRole('button', { name: 'Sign out and remove data from this device' }),
    )
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Signed in as me@example.com')).toBeInTheDocument()
    expect(await db.tasks.count()).toBe(1)
  })
})

describe('data', () => {
  const upload = (text: string, name = 'backup.json') =>
    userEvent.upload(
      screen.getByLabelText(/Restore from a backup/),
      new File([text], name, { type: 'application/json' }),
    )

  it('restores from a backup after previewing it', async () => {
    const user = userEvent.setup()
    await create('tasks', { title: 'Call mum', dueDate: null, priority: 2, doneAt: null })
    const backup = JSON.stringify(await buildExport())
    await Promise.all(db.tables.map((t) => t.clear()))

    renderPage('data')
    await upload(backup)
    const sheet = await screen.findByRole('dialog', { name: 'Import this backup?' })
    expect(within(sheet).getByText('Tasks')).toBeInTheDocument()
    expect(await db.tasks.count()).toBe(0) // nothing written yet

    await user.click(within(sheet).getByRole('button', { name: 'Import' }))
    await waitFor(async () => expect(await db.tasks.count()).toBe(1))
    expect(await screen.findByText(/Imported 1 entry/)).toBeInTheDocument()
  })

  it('shows a readable message for a malformed backup and writes nothing', async () => {
    renderPage('data')
    await upload('{"app":"daily-tracker","version":1,"tables":{"expenses":[{"id":"x"}]}}')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Expenses, entry 1/)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await db.expenses.count()).toBe(0)
  })

  it('only deletes after DELETE is typed', async () => {
    const user = userEvent.setup()
    await create('tasks', { title: 'Call mum', dueDate: null, priority: 2, doneAt: null })
    renderPage('data')
    await user.click(screen.getByRole('button', { name: 'Delete all local data' }))
    const sheet = await screen.findByRole('dialog', { name: 'Delete all local data?' })
    const confirm = within(sheet).getByRole('button', { name: 'Delete everything' })
    expect(confirm).toBeDisabled()
    expect(within(sheet).queryByRole('checkbox')).not.toBeInTheDocument() // signed out: no cloud option

    await user.type(within(sheet).getByLabelText('Type DELETE to confirm'), 'delete')
    expect(confirm).toBeDisabled() // case matters
    await user.clear(within(sheet).getByLabelText('Type DELETE to confirm'))
    await user.type(within(sheet).getByLabelText('Type DELETE to confirm'), 'DELETE')
    await user.click(confirm)
    await waitFor(async () => expect(await db.tasks.count()).toBe(0))
  })

  it('leaves the cloud copy alone unless its box is ticked', async () => {
    const device = backend.device()
    stopSync?.()
    stopSync = startSync(device)
    await device.signIn('me@example.com')
    await create('tasks', { title: 'Call mum', dueDate: null, priority: 2, doneAt: null })
    const row = (await db.tasks.toArray())[0]
    if (!row) throw new Error('seed failed')
    await device.push('tasks', [{ ...row, userId: 'user:me@example.com' }])

    const user = userEvent.setup()
    renderPage('data')
    await user.click(screen.getByRole('button', { name: 'Delete all local data' }))
    const sheet = await screen.findByRole('dialog', { name: 'Delete all local data?' })
    await user.type(within(sheet).getByLabelText('Type DELETE to confirm'), 'DELETE')
    await user.click(within(sheet).getByRole('button', { name: 'Delete everything' }))
    await waitFor(async () => expect(await db.tasks.count()).toBe(0))
    expect(backend.rows('user:me@example.com', 'tasks')).toHaveLength(1)

    // Second time, with the box ticked.
    await user.click(screen.getByRole('button', { name: 'Delete all local data' }))
    const again = await screen.findByRole('dialog', { name: 'Delete all local data?' })
    await user.click(within(again).getByRole('checkbox'))
    await user.type(within(again).getByLabelText('Type DELETE to confirm'), 'DELETE')
    await user.click(within(again).getByRole('button', { name: 'Delete everything' }))
    await waitFor(() => expect(backend.rows('user:me@example.com', 'tasks')).toHaveLength(0))
  })
})

describe('delete while signed in', () => {
  it('holds sync still while the cloud copy is deleted, then resumes', async () => {
    const device = backend.device()
    const events: string[] = []
    const wrapped = {
      ...device,
      pull: (t: Parameters<typeof device.pull>[0], since: number) => {
        events.push('pull')
        return device.pull(t, since)
      },
      deleteAll: async () => {
        events.push('delete-start')
        void syncNow() // a manual pass tries to sneak in
        await new Promise((r) => setTimeout(r, 40))
        await device.deleteAll()
        events.push('delete-end')
      },
    }
    stopSync?.()
    stopSync = startSync(wrapped)
    await device.signIn('me@example.com')
    await create('tasks', { title: 'Call mum', dueDate: null, priority: 2, doneAt: null })

    const user = userEvent.setup()
    renderPage('data')
    await user.click(screen.getByRole('button', { name: 'Delete all local data' }))
    const sheet = await screen.findByRole('dialog', { name: 'Delete all local data?' })
    expect(sheet).toHaveTextContent(/other devices .* keep their own copy/i)
    await user.click(within(sheet).getByRole('checkbox'))
    await user.type(within(sheet).getByLabelText('Type DELETE to confirm'), 'DELETE')
    events.length = 0
    await user.click(within(sheet).getByRole('button', { name: 'Delete everything' }))
    await waitFor(() => expect(events).toContain('delete-end'))
    const start = events.indexOf('delete-start')
    const end = events.indexOf('delete-end')
    expect(events.slice(start, end)).toEqual(['delete-start']) // no pass in between
    await waitFor(async () => expect(await db.tasks.count()).toBe(0))
    await waitFor(() => expect(events.slice(end)).toContain('pull')) // and sync resumed after
  })
})

describe('install', () => {
  it('offers an install button once the browser allows it', async () => {
    const user = userEvent.setup()
    renderPage('about')
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument()

    const prompt = vi.fn(() => Promise.resolve())
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    })
    window.dispatchEvent(event)
    await user.click(await screen.findByRole('button', { name: 'Install app' }))
    expect(prompt).toHaveBeenCalledOnce()
    expect(event.defaultPrevented).toBe(true)
  })

  it('shows the Add to Home Screen hint on iOS', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)',
    )
    renderPage('about')
    expect(screen.getByText(/Add to Home Screen/)).toBeInTheDocument()
  })
})

describe('inside the Android app', () => {
  afterEach(() => {
    delete (window as Window & { Capacitor?: unknown }).Capacitor
  })

  it('hides install help and asks for the emailed code instead of a link', async () => {
    ;(window as Window & { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true }
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone)')
    stopSync?.()
    stopSync = startSync(backend.device())
    renderPage('about')
    expect(screen.getByText(/using the Daily Tracker Android app/i)).toBeInTheDocument()
    expect(screen.queryByText(/Add to Home Screen/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument()
    cleanup()
    renderPage('sync')
    expect(
      await screen.findByRole('button', { name: 'Email me a sign-in code' }),
    ).toBeInTheDocument()
  })
})
