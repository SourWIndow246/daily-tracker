import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const listeners = vi.hoisted(() => new Map<string, (arg?: unknown) => void>())
const mocks = vi.hoisted(() => ({
  getLaunchUrl: vi.fn((): Promise<{ url: string } | undefined> => Promise.resolve(undefined)),
  quickAddWater: vi.fn(() => Promise.resolve('Water: 3 glasses today')),
  toast: vi.fn(),
}))

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: (name: string, fn: (arg?: unknown) => void) => {
      listeners.set(name, fn)
      return Promise.resolve({ remove: () => listeners.delete(name) })
    },
    getLaunchUrl: mocks.getLaunchUrl,
  },
}))
vi.mock('@/features/health/water.actions', () => ({ quickAddWater: mocks.quickAddWater }))
vi.mock('@/ui/Toast', () => ({ useToast: () => ({ toast: mocks.toast }) }))

import { ShortcutEvents } from './ShortcutEvents'

function Where() {
  const l = useLocation()
  const state = l.state as { quickAdd?: string } | null
  return (
    <>
      <p data-testid="where">{l.pathname}</p>
      <p data-testid="quick">{state?.quickAdd ?? ''}</p>
      <section id="card-health-mood">Mood</section>
    </>
  )
}

function setup(initial = ['/habits']) {
  return render(
    <MemoryRouter initialEntries={initial}>
      <ShortcutEvents />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  listeners.clear()
  vi.clearAllMocks()
  mocks.getLaunchUrl.mockResolvedValue(undefined)
})

describe('ShortcutEvents', () => {
  it('registers the warm-start listener and checks the cold-start URL', async () => {
    setup()
    await waitFor(() => expect(listeners.has('appUrlOpen')).toBe(true))
    await waitFor(() => expect(mocks.getLaunchUrl).toHaveBeenCalledTimes(1))
  })

  it('cold start: the launch URL opens Today scrolled to the check-in', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    mocks.getLaunchUrl.mockResolvedValue({ url: 'dailytracker://open/checkin' })
    setup()
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/))
    await waitFor(() => expect(scroll).toHaveBeenCalled())
    expect(document.activeElement).toBe(document.getElementById('card-health-mood'))
  })

  it('warm start: appUrlOpen "task" asks for the add-task sheet, keeping the page', async () => {
    setup()
    await waitFor(() => expect(listeners.has('appUrlOpen')).toBe(true))
    act(() => listeners.get('appUrlOpen')?.({ url: 'dailytracker://open/task' }))
    await waitFor(() => expect(screen.getByTestId('quick')).toHaveTextContent('tasks-add'))
    expect(screen.getByTestId('where')).toHaveTextContent('/habits')
  })

  it('warm start: appUrlOpen "weight" asks for the weight sheet', async () => {
    setup()
    await waitFor(() => expect(listeners.has('appUrlOpen')).toBe(true))
    act(() => listeners.get('appUrlOpen')?.({ url: 'dailytracker://open/weight' }))
    await waitFor(() => expect(screen.getByTestId('quick')).toHaveTextContent('weight-log'))
  })

  it('water adds one glass for today, shows Today and toasts', async () => {
    setup()
    await waitFor(() => expect(listeners.has('appUrlOpen')).toBe(true))
    act(() => listeners.get('appUrlOpen')?.({ url: 'dailytracker://open/water' }))
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('Water: 3 glasses today'))
    expect(mocks.quickAddWater).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/)
  })

  it('does not add a second glass when the same URL arrives twice at once', async () => {
    mocks.getLaunchUrl.mockResolvedValue({ url: 'dailytracker://open/water' })
    setup()
    await waitFor(() => expect(listeners.has('appUrlOpen')).toBe(true))
    await waitFor(() => expect(mocks.quickAddWater).toHaveBeenCalledTimes(1))
    act(() => listeners.get('appUrlOpen')?.({ url: 'dailytracker://open/water' }))
    expect(mocks.quickAddWater).toHaveBeenCalledTimes(1)
  })

  it('an unknown action on our scheme opens Today and nothing else', async () => {
    setup()
    await waitFor(() => expect(listeners.has('appUrlOpen')).toBe(true))
    act(() => listeners.get('appUrlOpen')?.({ url: 'dailytracker://open/settings' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/))
    expect(mocks.quickAddWater).not.toHaveBeenCalled()
  })

  it('ignores URLs from other schemes', async () => {
    setup()
    await waitFor(() => expect(listeners.has('appUrlOpen')).toBe(true))
    act(() => listeners.get('appUrlOpen')?.({ url: 'https://evil.example/settings' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/habits')
  })

  it('removes its listener on unmount', async () => {
    const { unmount } = setup()
    await waitFor(() => expect(listeners.has('appUrlOpen')).toBe(true))
    unmount()
    await waitFor(() => expect(listeners.has('appUrlOpen')).toBe(false))
  })
})
