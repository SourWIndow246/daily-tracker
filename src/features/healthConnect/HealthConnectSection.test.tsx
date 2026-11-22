import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { getSettings } from '@/core/settings'

const mocks = vi.hoisted(() => ({
  native: true,
  plugin: {
    getStatus: vi.fn(),
    requestHealthPermissions: vi.fn(),
    openSettings: vi.fn(() => Promise.resolve()),
    openPlayStore: vi.fn(() => Promise.resolve()),
  },
  sync: vi.fn(),
}))
vi.mock('@/core/platform', () => ({ isNative: () => mocks.native }))
vi.mock('./hc.plugin', () => ({ HealthConnect: mocks.plugin }))
vi.mock('./hc.sync', async (orig) => ({ ...(await orig<object>()), runSync: mocks.sync }))

import { HealthConnectSection } from './HealthConnectSection'

const all = ['steps', 'sleep', 'weight']
const synced = {
  state: 'synced',
  written: { steps: 3, sleep: 1, weight: 0 },
  missing: [],
  failed: [],
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  vi.clearAllMocks()
  mocks.native = true
  mocks.plugin.getStatus.mockResolvedValue({ status: 'available', granted: [] })
  mocks.sync.mockResolvedValue(synced)
})

describe('HealthConnectSection', () => {
  it('on the web only explains', () => {
    mocks.native = false
    render(<HealthConnectSection />)
    expect(screen.getByText(/part of the Android app/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Connect' })).not.toBeInTheDocument()
  })

  it('offers the Play Store when Health Connect is missing or old', async () => {
    mocks.plugin.getStatus.mockResolvedValue({ status: 'update-required', granted: [] })
    render(<HealthConnectSection />)
    await userEvent.click(await screen.findByRole('button', { name: /open google play/i }))
    expect(mocks.plugin.openPlayStore).toHaveBeenCalled()
  })

  it('explains an unsupported phone', async () => {
    mocks.plugin.getStatus.mockResolvedValue({ status: 'unsupported', granted: [] })
    render(<HealthConnectSection />)
    expect(await screen.findByTestId('hc-unsupported')).toBeInTheDocument()
  })

  it('connects: asks permission, saves only what was allowed, then syncs 30 days', async () => {
    mocks.plugin.requestHealthPermissions.mockResolvedValue({
      granted: ['steps', 'weight'],
      denied: ['sleep'],
    })
    render(<HealthConnectSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Connect' }))
    await waitFor(async () => expect((await getSettings()).healthConnect.enabled).toBe(true))
    const hc = (await getSettings()).healthConnect
    expect([hc.steps, hc.sleep, hc.weight]).toEqual([true, false, true])
    expect(mocks.plugin.requestHealthPermissions).toHaveBeenCalledWith({ types: all })
    await waitFor(() => expect(mocks.sync).toHaveBeenCalled(), { timeout: 8000 })
    expect(mocks.sync.mock.calls[0]?.[1]).toEqual({ force: true, full: ['steps', 'weight'] })
  })

  it('handles permission denied: stays disconnected and points to Health Connect', async () => {
    mocks.plugin.requestHealthPermissions.mockResolvedValue({ granted: [], denied: all })
    render(<HealthConnectSection />)
    await userEvent.click(await screen.findByRole('button', { name: 'Connect' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/did not give access/i)
    expect((await getSettings()).healthConnect.enabled).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: /open health connect/i }))
    expect(mocks.plugin.openSettings).toHaveBeenCalled()
  })

  it('when connected: shows last synced and Sync now forces a sync', async () => {
    const { setSettings } = await import('@/core/settings')
    await setSettings({
      healthConnect: {
        enabled: true,
        steps: true,
        sleep: true,
        weight: true,
        lastSyncAt: Date.now() - 5 * 60_000,
      },
    })
    mocks.plugin.getStatus.mockResolvedValue({ status: 'available', granted: all })
    render(<HealthConnectSection />)
    expect(await screen.findByTestId('hc-last-synced')).toHaveTextContent('5 min ago')
    await userEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      /Added 3 days of steps, 1 night of sleep/,
    )
    expect(mocks.sync.mock.calls[0]?.[1]).toEqual({ force: true })
  })

  it('turning a type off saves at once; turning it on asks permission first', async () => {
    const { setSettings } = await import('@/core/settings')
    await setSettings({
      healthConnect: { enabled: true, steps: true, sleep: true, weight: true, lastSyncAt: 1 },
    })
    mocks.plugin.getStatus.mockResolvedValue({ status: 'available', granted: ['steps', 'weight'] })
    mocks.plugin.requestHealthPermissions.mockResolvedValue({ granted: [], denied: ['sleep'] })
    render(<HealthConnectSection />)
    await userEvent.click(await screen.findByRole('switch', { name: /weight/i }))
    await waitFor(async () => expect((await getSettings()).healthConnect.weight).toBe(false))
    // Sleep is on but not allowed in Health Connect: it says so and can ask again.
    await userEvent.click(await screen.findByRole('button', { name: /allow sleep/i }))
    await waitFor(() =>
      expect(mocks.plugin.requestHealthPermissions).toHaveBeenCalledWith({ types: ['sleep'] }),
    )
  })
})
