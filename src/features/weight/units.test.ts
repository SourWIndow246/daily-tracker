import { describe, expect, it } from 'vitest'
import { settingsSchema } from '@/core/schema'
import {
  KG_PER_LB,
  displayValue,
  formatDelta,
  formatNumber,
  formatWeight,
  fromKg,
  parseNumberInput,
  parseWeightInput,
  toKg,
  weightRangeMessage,
} from './units'

describe('conversion', () => {
  it('uses the exact pound definition', () => {
    expect(KG_PER_LB).toBe(0.45359237)
    expect(fromKg(1, 'lb')).toBeCloseTo(2.2046226, 6)
    expect(fromKg(72.4, 'kg')).toBe(72.4)
  })
  it('stores pounds as kg rounded to a gram', () => {
    expect(toKg(160, 'lb')).toBe(72.575)
    expect(toKg(72.5, 'kg')).toBe(72.5)
  })
  it('a value typed in pounds reads back as the same pounds (1 decimal)', () => {
    for (let lb = 80; lb <= 400; lb += 0.1) {
      const typed = Math.round(lb * 10) / 10
      expect(displayValue(toKg(typed, 'lb'), 'lb')).toBe(typed)
    }
  })
  it('kg to lb and back stays within a gram', () => {
    for (const kg of [45, 61.3, 72.4, 99.9, 150]) {
      expect(Math.abs(toKg(fromKg(kg, 'lb'), 'lb') - kg)).toBeLessThan(0.001)
    }
  })
})

describe('formatting', () => {
  it('one decimal with the unit', () => {
    expect(formatWeight(72.44, 'kg')).toBe('72.4 kg')
    expect(formatWeight(72.575, 'lb')).toBe('160.0 lb')
    expect(formatNumber(70, 'kg')).toBe('70.0')
  })
  it('signed deltas, never "-0.0"', () => {
    expect(formatDelta(0.4, 'kg')).toBe('+0.4 kg')
    expect(formatDelta(-1.234, 'kg')).toBe('-1.2 kg')
    expect(formatDelta(0.01, 'kg')).toBe('0.0 kg')
    expect(formatDelta(-0.01, 'kg')).toBe('0.0 kg')
    expect(formatDelta(1, 'lb')).toBe('+2.2 lb')
  })
})

describe('input parsing', () => {
  it.each([
    ['72.5', 72.5],
    ['72,5', 72.5],
    [' 72 ', 72],
    ['72.5 kg', 72.5],
    ['.5', 0.5],
  ])('accepts %j', (t, n) => expect(parseNumberInput(t)).toBe(n))
  it.each(['', 'abc', '-3', '72..5', '1,234.5', '7 2', '72.5.1'])('rejects %j', (t) =>
    expect(parseNumberInput(t)).toBeNull(),
  )
  it('converts to kg in the viewer unit and rejects implausible weights', () => {
    expect(parseWeightInput('72,5', 'kg')).toBe(72.5)
    expect(parseWeightInput('160', 'lb')).toBe(72.575)
    expect(parseWeightInput('7', 'kg')).toBeNull()
    expect(parseWeightInput('19.9', 'kg')).toBeNull()
    expect(parseWeightInput('501', 'kg')).toBeNull()
    expect(parseWeightInput('30', 'lb')).toBeNull() // 13.6 kg
    expect(parseWeightInput('72.5', 'lb')).toBe(32.885) // 72.5 lb = 32.9 kg: allowed
  })
  it('states the limits in the viewer unit', () => {
    expect(weightRangeMessage('kg')).toBe('Enter a weight between 20 and 500 kg.')
    expect(weightRangeMessage('lb')).toBe('Enter a weight between 45 and 1102 lb.')
  })
})

describe('settings schema', () => {
  it('accepts the unit and a nullable goal, nothing else', () => {
    expect(settingsSchema.safeParse({ weightUnit: 'lb', goalWeightKg: 70 }).success).toBe(true)
    expect(settingsSchema.safeParse({ goalWeightKg: null }).success).toBe(true)
    expect(settingsSchema.safeParse({ weightUnit: 'st' }).success).toBe(false)
    expect(settingsSchema.safeParse({ goalWeightKg: 0 }).success).toBe(false)
  })
})
