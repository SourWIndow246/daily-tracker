import { act, cleanup, configure, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MotionConfig } from 'motion/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAppLock } from '@/core/appLockCrypto'
import { db } from '@/core/db'
import { isLocked } from '@/core/lockState'
import { getSettings, setSettings } from '@/core/settings'
import type { LockAfter } from '@/core/types'
import { AppLockGate } from './AppLockGate'

// The lock screen is a lazy chunk; give it room when the machine is busy.
configure({ asyncUtilTimeout: 6000 })
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
// Load the lazy chunk once up front so no single test pays for it.
beforeAll(async () => {
  await import('@/features/lock/LockScreen')
})

let visibility: DocumentVisibilityState = 'visible'
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })

function setVisibility(v: DocumentVisibilityState) {
  visibility = v
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

async function renderGate(pin?: string, lockAfter: LockAfter = 0) {
  if (pin) await setSettings({ appLock: await createAppLock(pin, { lockAfterMinutes: lockAfter }) })
  const root = document.createElement('div')
  root.id = 'root'
  document.body.append(root)
  return render(
    <MotionConfig reducedMotion="always">
      <AppLockGate>
        <main>
          <h1>Journal</h1>
          <p>Dear diary, Alex saved 500 rupees</p>
        </main>
      </AppLockGate>
    </MotionConfig>,
    { container: root },
  )
}

async function tapPin(user: ReturnType<typeof userEvent.setup>, pin: string) {
  for (const d of pin) await user.click(screen.getByRole('button', { name: d }))
}

const locked = () => screen.queryByRole('dialog', { name: 'Daily is locked' })

beforeEach(async () => {
  visibility = 'visible'
  await Promise.all(db.tables.map((t) => t.clear()))
})
afterEach(() => {
  cleanup()
  document.getElementById('root')?.remove()
  vi.restoreAllMocks()
})

describe('AppLockGate', () => {
  it('shows the app straight away when no lock is set', async () => {
    await renderGate()
    expect(await screen.findByText(/Dear diary/)).toBeInTheDocument()
    expect(locked()).toBeNull()
    expect(isLocked()).toBe(false)
  })

  it('renders none of the app while locked, and the screen is a modal dialog', async () => {
    await renderGate('2468')
    const dialog = await screen.findByRole('dialog', { name: 'Daily is locked' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(screen.queryByText(/Dear diary/)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Journal' })).toBeNull()
    expect(document.getElementById('root')).toHaveProperty('inert', true)
    expect(isLocked()).toBe(true)
    expect(screen.getByText('Your day, in your pocket.')).toBeInTheDocument()
  })

  it('keeps focus inside the lock screen', async () => {
    const user = userEvent.setup()
    await renderGate('2468')
    const dialog = await screen.findByRole('dialog', { name: 'Daily is locked' })
    await waitFor(() => expect(dialog).toHaveFocus())
    for (let i = 0; i < 20; i++) {
      await user.tab()
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
    for (let i = 0; i < 20; i++) {
      await user.tab({ shift: true })
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
  })

  it('a wrong PIN is refused and counted; the right one opens the app and resets the count', async () => {
    const user = userEvent.setup()
    await renderGate('2468')
    await screen.findByRole('dialog', { name: 'Daily is locked' })

    await tapPin(user, '1111')
    expect(await screen.findByText(/Wrong PIN\. 4 tries left/)).toBeInTheDocument()
    expect(screen.queryByText(/Dear diary/)).toBeNull()
    await waitFor(async () => expect((await getSettings()).appLock?.failed).toBe(1))

    await tapPin(user, '2468')
    expect(await screen.findByText(/Dear diary/)).toBeInTheDocument()
    await waitFor(() => expect(locked()).toBeNull())
    expect(isLocked()).toBe(false)
    expect((await getSettings()).appLock?.failed).toBe(0)
  })

  it('pauses PIN entry after five wrong tries, and the pause survives a reload', async () => {
    const user = userEvent.setup()
    await renderGate('2468')
    await screen.findByRole('dialog', { name: 'Daily is locked' })
    for (let i = 0; i < 5; i++) {
      await tapPin(user, '0000')
      await waitFor(async () => expect((await getSettings()).appLock?.failed).toBe(i + 1))
    }
    expect(await screen.findByText(/Try again in 0:30/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1' })).toBeDisabled()
    // Even the right PIN does nothing during the pause.
    await user.keyboard('2468')
    expect(screen.queryByText(/Dear diary/)).toBeNull()

    cleanup()
    document.getElementById('root')?.remove()
    await renderGate()
    expect(await screen.findByText(/Try again in 0:/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1' })).toBeDisabled()
  })

  it('accepts the PIN from a physical keyboard', async () => {
    const user = userEvent.setup()
    await renderGate('13579')
    await screen.findByRole('dialog', { name: 'Daily is locked' })
    await user.keyboard('13579')
    expect(await screen.findByText(/Dear diary/)).toBeInTheDocument()
  })

  it('Forgot PIN: erasing needs two confirmations and then removes data and the lock', async () => {
    const user = userEvent.setup()
    await renderGate('2468')
    await setSettings({ name: 'Alex' })
    await screen.findByRole('dialog', { name: 'Daily is locked' })
    await user.click(screen.getByRole('button', { name: 'Forgot PIN?' }))
    expect(screen.getByText(/only way out is to erase this device/i)).toBeInTheDocument()
    expect(screen.getByText(/already synced to your account comes back/i)).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: /Erase this device.s data and start again/ }),
    )
    const erase = screen.getByRole('button', { name: 'Erase everything' })
    expect(erase).toBeDisabled()
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'delete')
    expect(erase).toBeDisabled()
    await user.clear(screen.getByLabelText('Type DELETE to confirm'))
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE')
    await user.click(erase)

    expect(await screen.findByText(/Dear diary/)).toBeInTheDocument()
    const after = await getSettings()
    expect(after.appLock).toBeNull()
    expect(after.name).toBe('')
  })

  it('Forgot PIN can be backed out of without erasing anything', async () => {
    const user = userEvent.setup()
    await renderGate('2468')
    await screen.findByRole('dialog', { name: 'Daily is locked' })
    await user.click(screen.getByRole('button', { name: 'Forgot PIN?' }))
    await user.click(screen.getByRole('button', { name: 'Back to PIN' }))
    expect(screen.getByRole('group', { name: 'PIN pad' })).toBeInTheDocument()
    expect((await getSettings()).appLock).not.toBeNull()
  })
})

describe('locking again after time away', () => {
  async function unlockedGate(lockAfter: LockAfter) {
    const user = userEvent.setup()
    await renderGate('2468', lockAfter)
    await screen.findByRole('dialog', { name: 'Daily is locked' })
    await tapPin(user, '2468')
    await screen.findByText(/Dear diary/)
    await waitFor(() => expect(locked()).toBeNull())
  }

  it('Immediately: locks the moment the page is hidden', async () => {
    await unlockedGate(0)
    setVisibility('hidden')
    expect(await screen.findByRole('dialog', { name: 'Daily is locked' })).toBeInTheDocument()
    expect(screen.queryByText(/Dear diary/)).toBeNull()
  })

  it('1 minute: stays open on a short break, locks after a long one', async () => {
    await unlockedGate(1)
    const start = Date.now()
    const now = vi.spyOn(Date, 'now')

    now.mockReturnValue(start)
    setVisibility('hidden')
    now.mockReturnValue(start + 30_000)
    setVisibility('visible')
    expect(locked()).toBeNull()
    expect(screen.getByText(/Dear diary/)).toBeInTheDocument()

    now.mockReturnValue(start + 100_000)
    setVisibility('hidden')
    now.mockReturnValue(start + 100_000 + 61_000)
    setVisibility('visible')
    expect(await screen.findByRole('dialog', { name: 'Daily is locked' })).toBeInTheDocument()
    expect(screen.queryByText(/Dear diary/)).toBeNull()
  })

  it('5 minutes: four minutes away is still fine', async () => {
    await unlockedGate(5)
    const start = Date.now()
    const now = vi.spyOn(Date, 'now')
    now.mockReturnValue(start)
    setVisibility('hidden')
    now.mockReturnValue(start + 4 * 60_000)
    setVisibility('visible')
    expect(locked()).toBeNull()
    now.mockReturnValue(start + 5 * 60_000)
    setVisibility('hidden')
    now.mockReturnValue(start + 10 * 60_000 + 1)
    setVisibility('visible')
    expect(await screen.findByRole('dialog', { name: 'Daily is locked' })).toBeInTheDocument()
  })

  it('turning the lock on from Settings does not lock you out of the page you are on', async () => {
    await renderGate()
    await screen.findByText(/Dear diary/)
    await setSettings({ appLock: await createAppLock('2468') })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(locked()).toBeNull()
    expect(screen.getByText(/Dear diary/)).toBeInTheDocument()
  })
})
