/**
 * Pure weather model for the Today island: WMO code mapping, response parsing and the cache rules.
 * No network and no storage in here, so all of it is unit-tested directly.
 */
import { z } from 'zod'

export type WeatherKind =
  'clear' | 'partly-cloudy' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'thunder'

export const WEATHER_KINDS: readonly WeatherKind[] = [
  'clear',
  'partly-cloudy',
  'cloudy',
  'fog',
  'drizzle',
  'rain',
  'snow',
  'thunder',
]

/** WMO weather interpretation code to the scene it should draw. Unknown codes read as cloudy. */
export function kindFromCode(code: number): WeatherKind {
  if (code === 0 || code === 1) return 'clear'
  if (code === 2) return 'partly-cloudy'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'drizzle'
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 95 && code <= 99) return 'thunder'
  return 'cloudy'
}

const LABELS: Record<number, string> = {
  0: 'Clear',
  1: 'Mostly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Freezing fog',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Heavy drizzle',
  56: 'Freezing drizzle',
  57: 'Freezing drizzle',
  61: 'Light rain',
  63: 'Rain',
  65: 'Heavy rain',
  66: 'Freezing rain',
  67: 'Freezing rain',
  71: 'Light snow',
  73: 'Snow',
  75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Light showers',
  81: 'Showers',
  82: 'Heavy showers',
  85: 'Snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm, hail',
  99: 'Thunderstorm, hail',
}

const FALLBACK_LABEL: Record<WeatherKind, string> = {
  clear: 'Clear',
  'partly-cloudy': 'Partly cloudy',
  cloudy: 'Cloudy',
  fog: 'Fog',
  drizzle: 'Drizzle',
  rain: 'Rain',
  snow: 'Snow',
  thunder: 'Thunderstorm',
}

/** A short plain label such as "Light rain". */
export function labelFromCode(code: number): string {
  return LABELS[code] ?? FALLBACK_LABEL[kindFromCode(code)]
}

/** What the island needs about the weather right now. Temperatures are in degrees Celsius. */
export interface WeatherNow {
  kind: WeatherKind
  label: string
  code: number
  tempC: number
  feelsC: number
  isDay: boolean
  precipitationMm: number
  windKmh: number
}

const forecastSchema = z.object({
  current: z.object({
    temperature_2m: z.number(),
    apparent_temperature: z.number(),
    weather_code: z.number(),
    is_day: z.number(),
    precipitation: z.number(),
    wind_speed_10m: z.number(),
  }),
})

/** Validate an Open-Meteo forecast response. Returns null for anything unexpected. */
export function parseForecast(json: unknown): WeatherNow | null {
  const parsed = forecastSchema.safeParse(json)
  if (!parsed.success) return null
  const c = parsed.data.current
  return {
    kind: kindFromCode(c.weather_code),
    label: labelFromCode(c.weather_code),
    code: c.weather_code,
    tempC: c.temperature_2m,
    feelsC: c.apparent_temperature,
    isDay: c.is_day === 1,
    precipitationMm: c.precipitation,
    windKmh: c.wind_speed_10m,
  }
}

/** "24°" (whole degrees, never "-0°"). */
export function formatTemp(c: number): string {
  const n = Math.round(c)
  return `${n === 0 ? 0 : n}°`
}

/** The island's visible line: "24° · Light rain". The place goes on its own line. */
export function weatherLine(w: Pick<WeatherNow, 'tempC' | 'label'>): string {
  return `${formatTemp(w.tempC)} · ${w.label}`
}

/** Screen-reader and tooltip text with the feels-like temperature and the place. */
export function weatherAria(w: WeatherNow, place: string): string {
  const same = Math.round(w.feelsC) === Math.round(w.tempC)
  const feels = same ? '' : `, feels like ${formatTemp(w.feelsC)}`
  return `Weather in ${place}: ${w.label}, ${formatTemp(w.tempC)}${feels}`
}

/** Coordinates go over the network only at about 1 km precision. */
export function roundCoord(n: number): number {
  return Math.round(n * 100) / 100
}

export interface Place {
  name: string
  lat: number
  lon: number
}

const geocodeSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        admin1: z.string().optional(),
        country: z.string().optional(),
      }),
    )
    .optional(),
})

/** "Pune, Maharashtra, India": parts that are missing or repeat the previous one are dropped. */
export function placeName(r: { name: string; admin1?: string; country?: string }): string {
  const parts: string[] = []
  for (const p of [r.name, r.admin1, r.country]) {
    const t = p?.trim()
    if (t && parts[parts.length - 1] !== t) parts.push(t)
  }
  return parts.join(', ')
}

/** Validate a geocoding response into places (empty when nothing matched or the shape is off). */
export function parseGeocoding(json: unknown): Place[] {
  const parsed = geocodeSchema.safeParse(json)
  if (!parsed.success) return []
  return (parsed.data.results ?? []).map((r) => ({
    name: placeName(r),
    lat: roundCoord(r.latitude),
    lon: roundCoord(r.longitude),
  }))
}

/** A saved forecast. `lat`/`lon` are the rounded coordinates it was fetched for. */
export interface WeatherCache {
  lat: number
  lon: number
  fetchedAt: number
  weather: WeatherNow
}

/** Refresh at most this often. */
export const REFRESH_MS = 30 * 60_000
/** Older than this, a saved forecast is hidden rather than shown (it would be plainly wrong). */
export const MAX_SHOWN_AGE_MS = 12 * 60 * 60_000

export function cacheMatches(
  cache: WeatherCache | null,
  loc: { lat: number; lon: number },
): cache is WeatherCache {
  return !!cache && cache.lat === roundCoord(loc.lat) && cache.lon === roundCoord(loc.lon)
}

/** True when there is nothing usable saved for this place, or what is saved is 30+ minutes old. */
export function shouldRefresh(
  cache: WeatherCache | null,
  loc: { lat: number; lon: number },
  now: number,
): boolean {
  if (!cacheMatches(cache, loc)) return true
  const age = now - cache.fetchedAt
  return age < 0 || age >= REFRESH_MS
}

/** The forecast to show: the saved one for this place unless it is too old to trust. */
export function shownWeather(
  cache: WeatherCache | null,
  loc: { lat: number; lon: number } | null,
  now: number,
): WeatherNow | null {
  if (!loc || !cacheMatches(cache, loc)) return null
  const age = now - cache.fetchedAt
  return age > MAX_SHOWN_AGE_MS ? null : cache.weather
}

const cacheSchema = z.object({
  lat: z.number(),
  lon: z.number(),
  fetchedAt: z.number(),
  weather: z.object({
    kind: z.enum(WEATHER_KINDS as [WeatherKind, ...WeatherKind[]]),
    label: z.string(),
    code: z.number(),
    tempC: z.number(),
    feelsC: z.number(),
    isDay: z.boolean(),
    precipitationMm: z.number(),
    windKmh: z.number(),
  }),
})

export function parseCache(raw: unknown): WeatherCache | null {
  const parsed = cacheSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}
