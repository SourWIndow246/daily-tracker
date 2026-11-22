import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ThemeProvider } from '@/app/ThemeProvider'
import { verifyPin } from '@/core/appLockCrypto'
import { db } from '@/core/db'
import { getSettings } from '@/core/settings'
import { ToastProvider } from '@/ui/Toast'
import { SettingsSubPage } from './SettingsSubPage'

function renderLock() {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={['/settings/lock']}>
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
})
afterEach(() => cleanup())

async function turnOn(user: ReturnType<typeof userEvent.setup>, pin = '2468') {
  await user.click(await screen.findByRole('switch', { name: /Lock Daily with a PIN/ }))
  const sheet = await screen.findByRole('dialog', { name: 'Set a PIN' })
  await user.type(within(sheet).getByLabelText('PIN'), pin)
  await user.type(within(sheet).getByLabelText('Enter it again'), pin)
  await user.click(within(sheet).getByRole('button', { name: 'Turn on' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Set a PIN' })).toBeNull())
}

describe('App lock settings', () => {
  it('is off by default, with the forgot-PIN consequence explained', async () => {
    renderLock()
    expect(await screen.findByRole('heading', { level: 1, name: 'App lock' })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: /Lock Daily with a PIN/ })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(screen.queryByRole('radiogroup', { name: 'Lock after' })).toBeNull()
    expect(screen.getByText(/only way back in is to erase this device/)).toBeInTheDocument()
    // No fingerprint option on the web.
    expect(screen.queryByRole('switch', { name: 'Use fingerprint' })).toBeNull()
  })

  it('turns on with a PIN entered twice and stores only a hash', async () => {
    const user = userEvent.setup()
    renderLock()
    await turnOn(user, '2468')
    const lock = (await getSettings()).appLock
    if (!lock) throw new Error('lock was not saved')
    expect(JSON.stringify(lock)).not.toContain('2468')
    expect(await verifyPin('2468', lock)).toBe(true)
    expect(lock?.lockAfterMinutes).toBe(0)
    expect(screen.getByRole('switch', { name: /Lock Daily with a PIN/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  it('rejects a short PIN and a mismatch', async () => {
    const user = userEvent.setup()
    renderLock()
    await user.click(await screen.findByRole('switch', { name: /Lock Daily with a PIN/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Set a PIN' })
    const pin = within(sheet).getByLabelText('PIN')
    const again = within(sheet).getByLabelText('Enter it again')
    await user.type(pin, '12')
    await user.type(again, '12')
    await user.click(within(sheet).getByRole('button', { name: 'Turn on' }))
    expect(await within(sheet).findByText('Use 4 to 6 digits.')).toBeInTheDocument()

    await user.clear(pin)
    await user.clear(again)
    await user.type(pin, '1234')
    await user.type(again, '1235')
    await user.click(within(sheet).getByRole('button', { name: 'Turn on' }))
    expect(await within(sheet).findByText('The two PINs do not match.')).toBeInTheDocument()
    expect((await getSettings()).appLock).toBeNull()
  })

  it('only accepts digits, at most six', async () => {
    const user = userEvent.setup()
    renderLock()
    await user.click(await screen.findByRole('switch', { name: /Lock Daily with a PIN/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Set a PIN' })
    const pin = within(sheet).getByLabelText('PIN')
    await user.type(pin, '12ab3456789')
    expect(pin).toHaveValue('123456')
  })

  it('changes the lock-after time', async () => {
    const user = userEvent.setup()
    renderLock()
    await turnOn(user)
    await user.click(screen.getByRole('radio', { name: '5 minutes' }))
    await waitFor(async () => expect((await getSettings()).appLock?.lockAfterMinutes).toBe(5))
  })

  it('turning off needs the current PIN', async () => {
    const user = userEvent.setup()
    renderLock()
    await turnOn(user, '2468')
    await user.click(screen.getByRole('switch', { name: /Lock Daily with a PIN/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Turn off app lock' })
    await user.type(within(sheet).getByLabelText('Current PIN'), '0000')
    await user.click(within(sheet).getByRole('button', { name: 'Turn off' }))
    expect(await within(sheet).findByText('That is not your PIN.')).toBeInTheDocument()
    expect((await getSettings()).appLock).not.toBeNull()

    await user.clear(within(sheet).getByLabelText('Current PIN'))
    await user.type(within(sheet).getByLabelText('Current PIN'), '2468')
    await user.click(within(sheet).getByRole('button', { name: 'Turn off' }))
    await waitFor(async () => expect((await getSettings()).appLock).toBeNull())
  })

  it('changing the PIN needs the old one and keeps the lock-after choice', async () => {
    const user = userEvent.setup()
    renderLock()
    await turnOn(user, '2468')
    await user.click(screen.getByRole('radio', { name: '1 minute' }))
    await user.click(screen.getByRole('button', { name: 'Change PIN' }))
    const sheet = await screen.findByRole('dialog', { name: 'Change PIN' })
    await user.type(within(sheet).getByLabelText('Current PIN'), '2468')
    await user.type(within(sheet).getByLabelText('New PIN'), '97531')
    await user.type(within(sheet).getByLabelText('Enter it again'), '97531')
    await user.click(within(sheet).getByRole('button', { name: 'Change PIN' }))
    await waitFor(async () => expect((await getSettings()).appLock?.length).toBe(5))
    const lock = (await getSettings()).appLock
    if (!lock) throw new Error('lock was not saved')
    expect(lock.lockAfterMinutes).toBe(1)
    expect(await verifyPin('97531', lock)).toBe(true)
    expect(await verifyPin('2468', lock)).toBe(false)
  })
})
