import { useCallback, useEffect, useState } from 'react'
import type { WeatherLocation } from '@/core/types'
import { fetchForecast } from './weather.api'
import {
  readPromptDismissed,
  readWeatherCache,
  writePromptDismissed,
  writeWeatherCache,
} from './weather.cache'
import { roundCoord, shouldRefresh, shownWeather, type WeatherNow } from './weather.logic'

/** How often the open app checks whether the forecast is due. A fetch happens only if it is 30+ min old. */
const CHECK_MS = 5 * 60_000

/**
 * The current weather for a saved location, or null while there is none. It shows what is saved at
 * once, then refreshes in the background: at most every 30 minutes, and again when the app comes
 * back to the foreground or the network returns. A failed refresh keeps showing the saved forecast
 * (until it is too old to trust). Nothing here ever blocks or throws into the island.
 */
export function useWeather(loc: WeatherLocation | null): WeatherNow | null {
  const lat = loc ? roundCoord(loc.lat) : null
  const lon = loc ? roundCoord(loc.lon) : null
  const key = lat === null || lon === null ? '' : `${lat},${lon}`
  const saved = () =>
    lat === null || lon === null ? null : shownWeather(readWeatherCache(), { lat, lon }, Date.now())
  const [state, setState] = useState<{ key: string; weather: WeatherNow | null }>(() => ({
    key,
    weather: saved(),
  }))
  // A different place: start from what is saved for it (usually nothing) until a fetch lands.
  if (state.key !== key) setState({ key, weather: saved() })

  useEffect(() => {
    if (lat === null || lon === null) return
    const here = { lat, lon }
    let live = true
    let ctrl: AbortController | null = null

    const refresh = async () => {
      if (!shouldRefresh(readWeatherCache(), here, Date.now())) return
      ctrl?.abort()
      const mine = new AbortController()
      ctrl = mine
      try {
        const fresh = await fetchForecast(lat, lon, mine.signal)
        const cache = { lat, lon, fetchedAt: Date.now(), weather: fresh }
        writeWeatherCache(cache)
        if (live) setState({ key, weather: shownWeather(cache, here, cache.fetchedAt) })
      } catch {
        // Offline or Open-Meteo is down: keep whatever is already showing.
      }
    }
    const whenVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }

    void refresh()
    document.addEventListener('visibilitychange', whenVisible)
    window.addEventListener('online', whenVisible)
    const timer = setInterval(whenVisible, CHECK_MS)
    return () => {
      live = false
      ctrl?.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', whenVisible)
      window.removeEventListener('online', whenVisible)
    }
  }, [lat, lon, key])

  return state.key === key ? state.weather : null
}

/** Whether to offer the quiet "Show weather" chip, and how to dismiss it for good. */
export function useWeatherPrompt(): { dismissed: boolean; dismiss: () => void } {
  const [dismissed, setDismissed] = useState(readPromptDismissed)
  const dismiss = useCallback(() => {
    writePromptDismissed()
    setDismissed(true)
  }, [])
  return { dismissed, dismiss }
}
