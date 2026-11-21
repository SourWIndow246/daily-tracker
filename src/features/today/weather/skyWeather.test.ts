import { describe, expect, it } from 'vitest'
import { contrastRatio, paletteAt } from '../sky'
import { applyWeather, bodyDim, isPrecipitation } from './skyWeather'
import { WEATHER_KINDS } from './weather.logic'

const at = (h: number, m = 0) => new Date(2026, 10, 20, h, m, 0)
const TIMES: [number, number][] = [
  [2, 0],
  [6, 0],
  [8, 0],
  [12, 0],
  [17, 0],
  [18, 30],
  [20, 0],
  [23, 0],
]

describe('applyWeather', () => {
  it('leaves clear weather exactly as it was', () => {
    const p = paletteAt(at(12))
    expect(applyWeather(p, 'clear')).toBe(p)
  })

  it('keeps the phase and blend of the time of day', () => {
    const p = paletteAt(at(18, 30))
    const w = applyWeather(p, 'rain')
    expect([w.phase, w.from, w.to, w.mix]).toEqual([p.phase, p.from, p.to, p.mix])
  })

  it('makes the day sky darker under rain than when clear, and darker again in a storm', () => {
    const clear = paletteAt(at(12))
    const rain = applyWeather(clear, 'rain')
    const thunder = applyWeather(clear, 'thunder')
    const sum = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16)
    expect(sum(rain.skyTop)).toBeLessThan(sum(clear.skyTop))
    expect(sum(thunder.skyTop)).toBeLessThan(sum(rain.skyTop))
  })

  it('hides stars behind cloud and keeps clouds visible at night', () => {
    const night = paletteAt(at(23))
    expect(applyWeather(night, 'cloudy').starOpacity).toBeLessThan(0.3)
    expect(applyWeather(night, 'cloudy').cloudOpacity).toBeGreaterThanOrEqual(0.75)
  })

  it('keeps the text above 4.5:1 on the scrim in every kind and sky', () => {
    for (const kind of WEATHER_KINDS) {
      for (const [h, m] of TIMES) {
        const p = applyWeather(paletteAt(at(h, m)), kind)
        expect(contrastRatio(p.text, p.scrim), `${kind} ${h}:${m}`).toBeGreaterThanOrEqual(4.5)
        expect(
          contrastRatio(p.textMuted, p.scrim),
          `${kind} muted ${h}:${m}`,
        ).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('dims the sun and moon more as the weather gets heavier', () => {
    expect(bodyDim('clear')).toBe(1)
    expect(bodyDim('cloudy')).toBeLessThan(bodyDim('partly-cloudy'))
    expect(bodyDim('thunder')).toBeLessThan(bodyDim('rain'))
  })

  it('knows which kinds fall from the sky', () => {
    expect(WEATHER_KINDS.filter(isPrecipitation)).toEqual(['drizzle', 'rain', 'snow', 'thunder'])
  })
})
