import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'

const cap = vi.hoisted(() => {
  const state: { onUrl?: (e: { url: string }) => void; launch?: string } = {}
  return {
    state,
    App: {
      addListener: vi.fn(async (_event: string, cb: (e: { url: string }) => void) => {
        state.onUrl = cb
        return { remove: vi.fn(async () => {}) }
      }),
      getLaunchUrl: vi.fn(async () => (state.launch ? { url: state.launch } : undefined)),
    },
    Browser: { close: vi.fn(async () => {}) },
  }
})
vi.mock('@capacitor/app', () => ({ App: cap.App }))
vi.mock('@capacitor/browser', () => ({ Browser: cap.Browser }))

import { startSync } from '@/core/sync'
import { createMemoryBackend } from '@/core/sync/memoryAdapter'
import { ToastProvider } from '@/ui/Toast'
import { AuthCallbackEvents } from './AuthCallbackEvents'

let stop: (() => void) | undefined

function setup() {
  const adapter = createMemoryBackend().device()
  const finish = vi.spyOn(adapter, 'finishOAuth')
  stop = startSync(adapter)
  render(
    <ToastProvider>
      <AuthCallbackEvents />
    </ToastProvider>,
  )
  return { finish }
}

afterEach(() => {
  stop?.()
  cap.state.onUrl = undefined
  cap.state.launch = undefined
  vi.clearAllMocks()
})

describe('AuthCallbackEvents', () => {
  it('finishes Google sign-in from the callback, once, and closes the browser tab', async () => {
    const { finish } = setup()
    await waitFor(() => expect(cap.state.onUrl).toBeDefined())
    const url = 'dailytracker://auth-callback?code=abc123'
    cap.state.onUrl?.({ url })
    cap.state.onUrl?.({ url }) // Android can deliver the same link twice
    expect(await screen.findByText('Signed in with Google.')).toBeInTheDocument()
    expect(finish).toHaveBeenCalledTimes(1)
    expect(finish).toHaveBeenCalledWith(url)
    expect(cap.Browser.close).toHaveBeenCalled()
  })

  it('finishes it when the app was restarted and opened with the callback', async () => {
    cap.state.launch = 'dailytracker://auth-callback?code=xyz'
    const { finish } = setup()
    await waitFor(() =>
      expect(finish).toHaveBeenCalledWith('dailytracker://auth-callback?code=xyz'),
    )
  })

  it('ignores other links, such as shortcuts', async () => {
    const { finish } = setup()
    await waitFor(() => expect(cap.state.onUrl).toBeDefined())
    cap.state.onUrl?.({ url: 'dailytracker://open/water' })
    cap.state.onUrl?.({ url: 'https://example.com/auth-callback?code=1' })
    await new Promise((r) => setTimeout(r, 20))
    expect(finish).not.toHaveBeenCalled()
  })

  it('says so when the sign-in did not finish', async () => {
    setup()
    await waitFor(() => expect(cap.state.onUrl).toBeDefined())
    cap.state.onUrl?.({ url: 'dailytracker://auth-callback?error=access_denied' })
    expect(await screen.findByText(/Google sign-in did not finish/)).toBeInTheDocument()
    expect(cap.Browser.close).toHaveBeenCalled()
  })
})
