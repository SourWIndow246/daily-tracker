import { describe, expect, it } from 'vitest'
import {
  MAX_SHOWN_AGE_MS,
  REFRESH_MS,
  WEATHER_KINDS,
  formatTemp,
  kindFromCode,
  labelFromCode,
  parseCache,
  parseForecast,
  parseGeocoding,
  placeName,
  roundCoord,
  shouldRefresh,
  shownWeather,
  weatherAria,
  weatherLine,
  type WeatherCache,
  type WeatherNow,
} from './weather.logic'

describe('kindFromCode', () => {
  it.each([
    [0, 'clear'],
    [1, 'clear'],
    [2, 'partly-cloudy'],
    [3, 'cloudy'],
    [45, 'fog'],
    [48, 'fog'],
    [51, 'drizzle'],
    [57, 'drizzle'],
    [61, 'rain'],
    [65, 'rain'],
    [67, 'rain'],
    [80, 'rain'],
    [82, 'rain'],
    [71, 'snow'],
    [77, 'snow'],
    [85, 'snow'],
    [86, 'snow'],
    [95, 'thunder'],
    [96, 'thunder'],
    [99, 'thunder'],
    [1234, 'cloudy'],
  ] as const)('maps WMO %i to %s', (code, kind) => {
    expect(kindFromCode(code)).toBe(kind)
  })

  it('covers every kind', () => {
    const seen = new Set([0, 2, 3, 45, 51, 61, 71, 95].map(kindFromCode))
    expect([...seen].sort()).toEqual([...WEATHER_KINDS].sort())
  })
})

describe('labelFromCode', () => {
  it('gives plain labels', () => {
    expect(labelFromCode(61)).toBe('Light rain')
    expect(labelFromCode(0)).toBe('Clear')
    expect(labelFromCode(95)).toBe('Thunderstorm')
  })
  it('falls back to the kind for an unknown code', () => {
    expect(labelFromCode(1234)).toBe('Cloudy')
  })
})

const current = {
  temperature_2m: 24.4,
  apparent_temperature: 27.6,
  weather_code: 61,
  is_day: 1,
  precipitation: 0.3,
  wind_speed_10m: 11,
}

describe('parseForecast', () => {
  it('reads the current conditions', () => {
    expect(parseForecast({ current })).toEqual({
      kind: 'rain',
      label: 'Light rain',
      code: 61,
      tempC: 24.4,
      feelsC: 27.6,
      isDay: true,
      precipitationMm: 0.3,
      windKmh: 11,
    })
  })
  it('rejects anything unexpected', () => {
    expect(parseForecast(null)).toBeNull()
    expect(parseForecast({})).toBeNull()
    expect(parseForecast({ current: { ...current, weather_code: 'x' } })).toBeNull()
  })
})

describe('formatting', () => {
  it('rounds to whole degrees and never shows -0', () => {
    expect(formatTemp(24.4)).toBe('24°')
    expect(formatTemp(24.5)).toBe('25°')
    expect(formatTemp(-0.2)).toBe('0°')
    expect(formatTemp(-3.6)).toBe('-4°')
  })
  it('builds the island line and the spoken sentence', () => {
    const w = parseForecast({ current }) as WeatherNow
    expect(weatherLine(w)).toBe('24° · Light rain')
    expect(weatherAria(w, 'Pune')).toBe('Weather in Pune: Light rain, 24°, feels like 28°')
    expect(weatherAria({ ...w, feelsC: 24.1 }, 'Pune')).toBe('Weather in Pune: Light rain, 24°')
  })
  it('rounds coordinates to two decimals', () => {
    expect(roundCoord(18.520431)).toBe(18.52)
    expect(roundCoord(-73.856744)).toBe(-73.86)
  })
})

describe('geocoding', () => {
  it('names a place from its parts and drops repeats', () => {
    expect(placeName({ name: 'Pune', admin1: 'Maharashtra', country: 'India' })).toBe(
      'Pune, Maharashtra, India',
    )
    expect(placeName({ name: 'Singapore', admin1: 'Singapore', country: 'Singapore' })).toBe(
      'Singapore',
    )
    expect(placeName({ name: 'Nowhere' })).toBe('Nowhere')
  })
  it('parses results with rounded coordinates, and empty for no match or a bad shape', () => {
    expect(
      parseGeocoding({
        results: [
          {
            name: 'Pune',
            latitude: 18.51957,
            longitude: 73.85535,
            admin1: 'Maharashtra',
            country: 'India',
          },
        ],
      }),
    ).toEqual([{ name: 'Pune, Maharashtra, India', lat: 18.52, lon: 73.86 }])
    expect(parseGeocoding({ generationtime_ms: 1 })).toEqual([])
    expect(parseGeocoding('nope')).toEqual([])
  })
})

describe('cache rules', () => {
  const loc = { lat: 18.52, lon: 73.86 }
  const weather = parseForecast({ current }) as WeatherNow
  const NOW = 1_000_000_000_000
  const cache = (ageMs: number, over: Partial<WeatherCache> = {}): WeatherCache => ({
    ...loc,
    fetchedAt: NOW - ageMs,
    weather,
    ...over,
  })

  it('refreshes when nothing is saved', () => {
    expect(shouldRefresh(null, loc, NOW)).toBe(true)
  })
  it('does not refresh inside 30 minutes', () => {
    expect(shouldRefresh(cache(0), loc, NOW)).toBe(false)
    expect(shouldRefresh(cache(REFRESH_MS - 1), loc, NOW)).toBe(false)
  })
  it('refreshes at 30 minutes', () => {
    expect(shouldRefresh(cache(REFRESH_MS), loc, NOW)).toBe(true)
  })
  it('refreshes for another place, and when the clock went backwards', () => {
    expect(shouldRefresh(cache(0, { lat: 19 }), loc, NOW)).toBe(true)
    expect(shouldRefresh(cache(-60_000), loc, NOW)).toBe(true)
  })
  it('matches the saved forecast to unrounded coordinates', () => {
    expect(shouldRefresh(cache(0), { lat: 18.5204, lon: 73.8567 }, NOW)).toBe(false)
  })
  it('shows a stale forecast until it is 12 hours old', () => {
    expect(shownWeather(cache(REFRESH_MS * 3), loc, NOW)).toBe(weather)
    expect(shownWeather(cache(MAX_SHOWN_AGE_MS + 1), loc, NOW)).toBeNull()
  })
  it('shows nothing without a location or for another place', () => {
    expect(shownWeather(cache(0), null, NOW)).toBeNull()
    expect(shownWeather(cache(0, { lon: 1 }), loc, NOW)).toBeNull()
  })
  it('validates what comes back from storage', () => {
    expect(parseCache(JSON.parse(JSON.stringify(cache(0))))).toEqual(cache(0))
    expect(parseCache({ lat: 1 })).toBeNull()
    expect(parseCache('x')).toBeNull()
  })
})
