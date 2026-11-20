import { afterEach, describe, expect, it, vi } from 'vitest'
import { prefetchScreens } from './prefetchScreens'

afterEach(() => vi.useRealTimers())

describe('prefetchScreens', () => {
  it('loads screens one at a time, in order, only when idle, and survives a failed load', async () => {
    vi.useFakeTimers()
    const order: string[] = []
    let inFlight = 0
    let maxInFlight = 0
    const loader =
      (name: string, fail = false) =>
      async () => {
        inFlight++
        maxInFlight = Math.max(maxInFlight, inFlight)
        order.push(name)
        await Promise.resolve()
        inFlight--
        if (fail) throw new Error('chunk failed')
      }
    prefetchScreens([loader('a'), loader('b', true), loader('c')])
    expect(order).toEqual([]) // nothing before the browser is idle
    await vi.runAllTimersAsync()
    expect(order).toEqual(['a', 'b', 'c'])
    expect(maxInFlight).toBe(1)
  })
})
