import { describe, expect, it } from 'vitest'
import { isPlausibleCursor, keysetAfter } from './paging'

describe('isPlausibleCursor', () => {
  const now = 1_700_000_000_000
  it('accepts ordinary and slightly-ahead values', () => {
    expect(isPlausibleCursor(0, now)).toBe(true)
    expect(isPlausibleCursor(now, now)).toBe(true)
    expect(isPlausibleCursor(now + 4 * 60_000, now)).toBe(true)
  })
  it('rejects non-finite, non-numeric and far-future values', () => {
    for (const v of [NaN, Infinity, -Infinity, '5', null, undefined, now + 6 * 60_000, 9e18]) {
      expect(isPlausibleCursor(v, now)).toBe(false)
    }
  })
})

describe('keysetAfter', () => {
  it('builds the strictly-after filter on (synced_at, id)', () => {
    const id = '0190a1a0-0000-7000-8000-000000000001'
    expect(keysetAfter(42, id)).toBe(`synced_at.gt.42,and(synced_at.eq.42,id.gt.${id})`)
  })
  it('refuses an id that could break out of the filter string', () => {
    expect(() => keysetAfter(1, 'x),id.gt.(')).toThrow()
  })
})
