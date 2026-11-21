import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, cycleTrackerOn } from './settings'
import { settingsSchema } from './schema'

describe('cycleTrackerOn', () => {
  it('is on by default for women and off otherwise', () => {
    expect(cycleTrackerOn({ gender: 'female', cycleTracking: null })).toBe(true)
    expect(cycleTrackerOn({ gender: 'male', cycleTracking: null })).toBe(false)
    expect(cycleTrackerOn({ gender: null, cycleTracking: null })).toBe(false)
  })
  it('follows an explicit choice either way', () => {
    expect(cycleTrackerOn({ gender: 'female', cycleTracking: false })).toBe(false)
    expect(cycleTrackerOn({ gender: 'nonbinary', cycleTracking: true })).toBe(true)
  })
})

describe('gender setting', () => {
  it('starts unanswered and accepts only known values', () => {
    expect(DEFAULT_SETTINGS.gender).toBeNull()
    expect(settingsSchema.safeParse({ gender: 'female' }).success).toBe(true)
    expect(settingsSchema.safeParse({ gender: 'other-thing' }).success).toBe(false)
  })
})
