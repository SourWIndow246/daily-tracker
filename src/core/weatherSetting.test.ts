import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { settingsSchema, weatherLocationSchema } from './schema'
import { DEFAULT_SETTINGS, getSettings, setSettings } from './settings'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('weatherLocation setting', () => {
  it('is off by default', () => {
    expect(DEFAULT_SETTINGS.weatherLocation).toBeNull()
  })

  it('parses old settings that do not have it', () => {
    const parsed = settingsSchema.safeParse({ name: 'A', waterGoal: 8 })
    expect(parsed.success).toBe(true)
    expect(parsed.data).not.toHaveProperty('weatherLocation')
  })

  it('accepts a place or null, and rejects bad coordinates or a blank name', () => {
    expect(weatherLocationSchema.safeParse({ lat: 18.52, lon: 73.86, name: 'Pune' }).success).toBe(
      true,
    )
    expect(settingsSchema.safeParse({ weatherLocation: null }).success).toBe(true)
    expect(weatherLocationSchema.safeParse({ lat: 91, lon: 0, name: 'x' }).success).toBe(false)
    expect(weatherLocationSchema.safeParse({ lat: 0, lon: 181, name: 'x' }).success).toBe(false)
    expect(weatherLocationSchema.safeParse({ lat: 0, lon: 0, name: '  ' }).success).toBe(false)
    expect(weatherLocationSchema.safeParse({ lat: 'a', lon: 0, name: 'x' }).success).toBe(false)
  })

  it('saves, reads back and clears', async () => {
    await setSettings({ weatherLocation: { lat: 18.52, lon: 73.86, name: 'Pune' } })
    expect((await getSettings()).weatherLocation).toEqual({ lat: 18.52, lon: 73.86, name: 'Pune' })
    await setSettings({ weatherLocation: null })
    expect((await getSettings()).weatherLocation).toBeNull()
  })

  it('does not disturb the other settings', async () => {
    await setSettings({ name: 'Sam' })
    await setSettings({ weatherLocation: { lat: 1, lon: 2, name: 'Here' } })
    expect((await getSettings()).name).toBe('Sam')
  })
})
