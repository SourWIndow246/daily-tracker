import { parseCache, type WeatherCache } from './weather.logic'

const KEY = 'dt.weather.v1'
const DISMISS_KEY = 'dt.weather.promptDismissed'

/** The saved forecast, or null. Storage can be missing or blocked, so every touch is guarded. */
export function readWeatherCache(): WeatherCache | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? parseCache(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function writeWeatherCache(cache: WeatherCache): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache))
  } catch {
    // Private mode or full storage: the forecast just is not remembered.
  }
}

export function clearWeatherCache(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}

/** Whether the quiet "Show weather" chip on the island was dismissed. */
export function readPromptDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

export function writePromptDismissed(): void {
  try {
    localStorage.setItem(DISMISS_KEY, '1')
  } catch {
    // Dismissed for this visit only.
  }
}
