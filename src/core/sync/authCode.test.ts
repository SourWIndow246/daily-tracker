import { describe, expect, it } from 'vitest'
import { codeErrorMessage, normalizeCode } from './authCode'

describe('normalizeCode', () => {
  it('accepts 6 to 10 digits', () => {
    expect(normalizeCode('123456')).toBe('123456')
    expect(normalizeCode('1234567890')).toBe('1234567890')
  })
  it('ignores spaces and dashes people paste in', () => {
    expect(normalizeCode(' 123 456 ')).toBe('123456')
    expect(normalizeCode('123-456')).toBe('123456')
  })
  it('rejects too short, too long and non-digits', () => {
    expect(normalizeCode('12345')).toBeNull()
    expect(normalizeCode('12345678901')).toBeNull()
    expect(normalizeCode('12a456')).toBeNull()
    expect(normalizeCode('')).toBeNull()
  })
})

describe('codeErrorMessage', () => {
  it('explains an expired or invalid code', () => {
    expect(codeErrorMessage(new Error('Token has expired or is invalid'))).toMatch(
      /wrong or has expired/i,
    )
  })
  it('explains rate limiting', () => {
    expect(codeErrorMessage(Object.assign(new Error('x'), { status: 429 }))).toMatch(/too many/i)
  })
  it('explains a network failure', () => {
    expect(codeErrorMessage(new Error('Failed to fetch'))).toMatch(/connection/i)
  })
  it('falls back to a generic line', () => {
    expect(codeErrorMessage('???')).toMatch(/could not check/i)
  })
})
