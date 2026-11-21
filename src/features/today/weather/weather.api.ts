import {
  parseForecast,
  parseGeocoding,
  roundCoord,
  type Place,
  type WeatherNow,
} from './weather.logic'

const FORECAST = 'https://api.open-meteo.com/v1/forecast'
const GEOCODING = 'https://geocoding-api.open-meteo.com/v1/search'
const TIMEOUT_MS = 10_000

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const ctrl = new AbortController()
  const stop = () => ctrl.abort()
  const timer = setTimeout(stop, TIMEOUT_MS)
  signal?.addEventListener('abort', stop)
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!res.ok) throw new Error(`Open-Meteo answered ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
  }
}

/** The current conditions for a place. Coordinates are rounded to 2 decimals before they leave. */
export async function fetchForecast(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<WeatherNow> {
  const q = new URLSearchParams({
    latitude: String(roundCoord(lat)),
    longitude: String(roundCoord(lon)),
    current: 'temperature_2m,apparent_temperature,weather_code,is_day,precipitation,wind_speed_10m',
    timezone: 'auto',
  })
  const weather = parseForecast(await getJson(`${FORECAST}?${q.toString()}`, signal))
  if (!weather) throw new Error('Unexpected forecast response')
  return weather
}

/** City search; at most five matches. */
export async function searchPlaces(name: string, signal?: AbortSignal): Promise<Place[]> {
  const q = new URLSearchParams({ name: name.trim(), count: '5', language: 'en', format: 'json' })
  return parseGeocoding(await getJson(`${GEOCODING}?${q.toString()}`, signal))
}
