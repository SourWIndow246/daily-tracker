import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readWeatherCache, writeWeatherCache } from './weather.cache'
import { REFRESH_MS, type WeatherNow } from './weather.logic'
import { useWeather } from './useWeather'

const loc = { lat: 18.52, lon: 73.86, name: 'Pune' }
const reply = (code: number, temp = 24) =>
  new Response(
    JSON.stringify({
      current: {
        temperature_2m: temp,
        apparent_temperature: temp + 2,
        weather_code: code,
        is_day: 1,
        precipitation: 0,
        wind_speed_10m: 4,
      },
    }),
  )

const snowy: WeatherNow = {
  kind: 'snow',
  label: 'Snow',
  code: 73,
  tempC: -2,
  feelsC: -5,
  isDay: true,
  precipitationMm: 1,
  windKmh: 3,
}
const save = (ageMs: number, lat = 18.52, lon = 73.86) =>
  writeWeatherCache({ lat, lon, fetchedAt: Date.now() - ageMs, weather: snowy })

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('useWeather', () => {
  it('is null and fetches nothing without a location', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => useWeather(null))
    expect(result.current).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fetches, shows and saves the forecast', async () => {
    const fetchMock = vi.fn(async () => reply(61))
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => useWeather(loc))
    await waitFor(() => expect(result.current?.label).toBe('Light rain'))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(readWeatherCache()?.weather.kind).toBe('rain')
  })

  it('shows a fresh saved forecast at once and does not fetch again', () => {
    save(60_000)
    const fetchMock = vi.fn(async () => reply(0))
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => useWeather(loc))
    expect(result.current?.kind).toBe('snow')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refreshes a forecast older than 30 minutes, showing the old one meanwhile', async () => {
    save(REFRESH_MS + 1000)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply(0, 30)),
    )
    const { result } = renderHook(() => useWeather(loc))
    expect(result.current?.kind).toBe('snow')
    await waitFor(() => expect(result.current?.kind).toBe('clear'))
  })

  it('keeps showing the saved forecast when offline', async () => {
    save(REFRESH_MS * 2)
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => useWeather(loc))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(result.current?.kind).toBe('snow')
  })

  it('refreshes when the app returns to the foreground, but only when due', async () => {
    const fetchMock = vi.fn(async () => reply(61))
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => useWeather(loc))
    await waitFor(() => expect(result.current).not.toBeNull())
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(fetchMock).toHaveBeenCalledTimes(1) // still fresh: no second request

    save(REFRESH_MS + 1)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })

  it('ignores a saved forecast for a different place', async () => {
    save(0, 1, 2)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply(0)),
    )
    const { result } = renderHook(() => useWeather(loc))
    expect(result.current).toBeNull()
    await waitFor(() => expect(result.current?.kind).toBe('clear'))
  })

  it('never throws when storage is blocked', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply(0)),
    )
    const { result } = renderHook(() => useWeather(loc))
    await waitFor(() => expect(result.current?.kind).toBe('clear'))
    get.mockRestore()
    set.mockRestore()
  })
})
