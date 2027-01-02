import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import type { SyncSession } from '@/core/sync'

let session: SyncSession
vi.mock('@/core/sync', () => ({ useSyncSession: () => session }))

import { SyncNotice } from './SyncNotice'

const draw = () => (
  <MemoryRouter>
    <SyncNotice />
  </MemoryRouter>
)
const signedOut: SyncSession = { configured: true, user: null, ready: true }
const signedIn: SyncSession = { ...signedOut, user: { id: 'u', email: null } }

beforeEach(() => {
  localStorage.clear()
  session = signedOut
})

it('tells someone signed out that nothing syncs, and leads to sign-in', () => {
  render(draw())
  expect(screen.getByText(/not syncing with your phone/i)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/settings/sync')
})

it('stays away when signed in, before that is known, and in a build without sync', () => {
  for (const s of [signedIn, { ...signedOut, ready: false }, { ...signedOut, configured: false }]) {
    session = s
    const { unmount } = render(draw())
    expect(screen.queryByText(/not syncing/i)).not.toBeInTheDocument()
    unmount()
  }
})

it('stays hidden once dismissed, until someone has signed in and out again', async () => {
  const first = render(draw())
  await userEvent.click(screen.getByRole('button', { name: 'Hide this notice' }))
  expect(screen.queryByText(/not syncing/i)).not.toBeInTheDocument()
  first.unmount()

  const again = render(draw())
  expect(screen.queryByText(/not syncing/i)).not.toBeInTheDocument()
  session = signedIn
  again.rerender(draw())
  session = signedOut
  again.rerender(draw())
  expect(screen.getByText(/not syncing/i)).toBeInTheDocument()
})
