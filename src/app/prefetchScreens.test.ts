import { afterEach, describe, expect, it, vi } from 'vitest'
import { prefetchRoute, prefetchScreens } from './prefetchScreens'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function loader(order: string[], name: string, fail = false) {
  return async () => {
    order.push(name)
    await Promise.resolve()
    if (fail) throw new Error('chunk failed')
  }
}

describe('prefetchScreens', () => {
  it('loads screens one at a time, in order, only after a start-up delay, and survives a failure', async () => {
    vi.useFakeTimers()
    const order: string[] = []
    prefetchScreens([loader(order, 'a'), loader(order, 'b', true), loader(order, 'c')])
    await vi.advanceTimersByTimeAsync(2900)
    expect(order).toEqual([]) // nothing before the delay
    await vi.runAllTimersAsync()
    expect(order).toEqual(['a', 'b', 'c'])
  })

  it('does nothing when the user has Data Saver on', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('navigator', { ...navigator, connection: { saveData: true } })
    const order: string[] = []
    prefetchScreens([loader(order, 'a')])
    await vi.runAllTimersAsync()
    expect(order).toEqual([])
  })
})

describe('prefetchRoute', () => {
  it('loads a heavy screen once, on first call only, and ignores unknown paths', () => {
    const order: string[] = []
    const table = { '/x': [loader(order, 'x')] }
    prefetchRoute('/x', table)
    prefetchRoute('/x', table)
    prefetchRoute('/nope', table)
    expect(order).toEqual(['x'])
  })
})
