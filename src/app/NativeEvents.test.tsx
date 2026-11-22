import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const listeners = vi.hoisted(() => new Map<string, (arg?: unknown) => void>())
const mocks = vi.hoisted(() => ({
  minimizeApp: vi.fn(() => Promise.resolve()),
  setStyle: vi.fn(() => Promise.resolve()),
  syncNow: vi.fn(() => Promise.resolve()),
  syncReminders: vi.fn(() => Promise.resolve()),
  watchPlanData: vi.fn<(cb: () => void) => () => void>(() => () => {}),
  watchDateChange: vi.fn<(cb: () => void) => () => void>(() => () => {}),
}))

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: (name: string, fn: (arg?: unknown) => void) => {
      listeners.set(name, fn)
      return Promise.resolve({ remove: () => listeners.delete(name) })
    },
    minimizeApp: mocks.minimizeApp,
  },
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    addListener: (name: string, fn: (arg?: unknown) => void) => {
      listeners.set(name, fn)
      return Promise.resolve({ remove: () => listeners.delete(name) })
    },
  },
}))
vi.mock('@capacitor/core', () => ({
  SystemBars: { setStyle: mocks.setStyle },
  SystemBarsStyle: { Dark: 'DARK', Light: 'LIGHT', Default: 'DEFAULT' },
}))
vi.mock('@/core/sync', () => ({ syncNow: mocks.syncNow }))
vi.mock('@/core/reminders.native', () => ({ syncReminders: mocks.syncReminders }))
vi.mock('@/core/reminders.load', () => ({
  watchPlanData: mocks.watchPlanData,
  watchDateChange: mocks.watchDateChange,
}))

import { backAction } from './backAction'
import { NativeEvents } from './NativeEvents'

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname}</p>
}

function setup(initial: string[], index?: number) {
  return render(
    <MemoryRouter
      initialEntries={initial}
      {...(index === undefined ? {} : { initialIndex: index })}
    >
      <NativeEvents />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  listeners.clear()
  vi.clearAllMocks()
})

describe('backAction', () => {
  it('goes back through history, else home, else minimises at the root', () => {
    expect(backAction({ pathname: '/habits', hasHistory: true })).toBe('back')
    expect(backAction({ pathname: '/habits', hasHistory: false })).toBe('home')
    expect(backAction({ pathname: '/', hasHistory: true })).toBe('minimize')
    expect(backAction({ pathname: '/', hasHistory: false })).toBe('minimize')
  })

  it('goes up to Me from a settings sub-page opened without history', () => {
    expect(backAction({ pathname: '/settings/goals', hasHistory: false })).toBe('up')
    expect(backAction({ pathname: '/settings/goals', hasHistory: true })).toBe('back')
  })
})

describe('NativeEvents', () => {
  it('minimises the app on back at the root', async () => {
    setup(['/'])
    await waitFor(() => expect(listeners.has('backButton')).toBe(true))
    act(() => listeners.get('backButton')?.({ canGoBack: false }))
    expect(mocks.minimizeApp).toHaveBeenCalled()
  })

  it('goes back one screen elsewhere', async () => {
    setup(['/', '/habits'], 1)
    await waitFor(() => expect(listeners.has('backButton')).toBe(true))
    act(() => listeners.get('backButton')?.({ canGoBack: true }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/))
    expect(mocks.minimizeApp).not.toHaveBeenCalled()
  })

  it('syncs when the app resumes', async () => {
    setup(['/'])
    await waitFor(() => expect(listeners.has('resume')).toBe(true))
    act(() => listeners.get('resume')?.())
    expect(mocks.syncNow).toHaveBeenCalled()
  })

  it('opens Today when a reminder is tapped', async () => {
    setup(['/', '/money'], 1)
    await waitFor(() => expect(listeners.has('localNotificationActionPerformed')).toBe(true))
    act(() =>
      listeners.get('localNotificationActionPerformed')?.({
        actionId: 'tap',
        notification: { id: 1, extra: { route: '/' } },
      }),
    )
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/))
  })

  it('re-plans the reminders on start, when the data changes, at a new day and on resume', async () => {
    setup(['/'])
    await waitFor(() => expect(mocks.syncReminders).toHaveBeenCalledTimes(1))
    expect(mocks.watchPlanData).toHaveBeenCalledTimes(1)
    expect(mocks.watchDateChange).toHaveBeenCalledTimes(1)
    mocks.watchPlanData.mock.calls[0]?.[0]()
    mocks.watchDateChange.mock.calls[0]?.[0]()
    act(() => listeners.get('resume')?.())
    await waitFor(() => expect(mocks.syncReminders).toHaveBeenCalledTimes(4))
  })

  it('opens the medicine page when a dose reminder is tapped', async () => {
    setup(['/money'], 0)
    await waitFor(() => expect(listeners.has('localNotificationActionPerformed')).toBe(true))
    act(() =>
      listeners.get('localNotificationActionPerformed')?.({
        actionId: 'tap',
        notification: { id: 2000, extra: { route: '/meds', kind: 'med' } },
      }),
    )
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/meds$/))
  })
})

describe('backAction with the tab layout', () => {
  it('steps back from any tab page and only leaves the app from Today', () => {
    for (const pathname of ['/insights', '/settings', '/tasks']) {
      expect(backAction({ pathname, hasHistory: true })).toBe('back')
      expect(backAction({ pathname, hasHistory: false })).toBe('home')
    }
    expect(backAction({ pathname: '/', hasHistory: false })).toBe('minimize')
  })
})
