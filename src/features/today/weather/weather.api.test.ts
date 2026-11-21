import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchForecast, searchPlaces } from './weather.api'

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
const firstUrl = (m: ReturnType<typeof vi.fn>) => new URL((m.mock.calls[0] as [string])[0])

afterEach(() => vi.unstubAllGlobals())

describe('fetchForecast', () => {
  it('asks Open-Meteo for the current fields with coordinates rounded to 2 decimals', async () => {
    const fetchMock = vi.fn(async () =>
      ok({
        current: {
          temperature_2m: 20,
          apparent_temperature: 19,
          weather_code: 3,
          is_day: 0,
          precipitation: 0,
          wind_speed_10m: 5,
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const w = await fetchForecast(18.520431, 73.856744)
    expect(w.kind).toBe('cloudy')
    const url = firstUrl(fetchMock)
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast')
    expect(url.searchParams.get('latitude')).toBe('18.52')
    expect(url.searchParams.get('longitude')).toBe('73.86')
    expect(url.searchParams.get('timezone')).toBe('auto')
    expect(url.searchParams.get('current')).toBe(
      'temperature_2m,apparent_temperature,weather_code,is_day,precipitation,wind_speed_10m',
    )
  })

  it('throws on an HTTP error or a malformed body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 500 })),
    )
    await expect(fetchForecast(1, 2)).rejects.toThrow()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ok({ nope: true })),
    )
    await expect(fetchForecast(1, 2)).rejects.toThrow()
  })
})

describe('searchPlaces', () => {
  it('searches by name, five results, and returns named places', async () => {
    const fetchMock = vi.fn(async () =>
      ok({
        results: [
          {
            name: 'Pune',
            latitude: 18.52,
            longitude: 73.86,
            admin1: 'Maharashtra',
            country: 'India',
          },
        ],
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const places = await searchPlaces(' Pune ')
    expect(places).toEqual([{ name: 'Pune, Maharashtra, India', lat: 18.52, lon: 73.86 }])
    const url = firstUrl(fetchMock)
    expect(url.origin).toBe('https://geocoding-api.open-meteo.com')
    expect(url.searchParams.get('name')).toBe('Pune')
    expect(url.searchParams.get('count')).toBe('5')
  })
})
