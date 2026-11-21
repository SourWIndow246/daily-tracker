import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { MapPin, Search } from 'lucide-react'
import { setSettings, useSettings } from '@/core/settings'
import { searchPlaces } from '@/features/today/weather/weather.api'
import { clearWeatherCache } from '@/features/today/weather/weather.cache'
import { roundCoord, type Place } from '@/features/today/weather/weather.logic'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { TextInput } from '@/ui/TextInput'

const CURRENT_LOCATION_NAME = 'Current location'

const GEO_MESSAGES = {
  denied:
    'Location is off for Daily Tracker, so it cannot find where you are. You can allow it in your phone settings, or search for your city below instead.',
  unavailable: 'Could not work out where you are just now. Search for your city below instead.',
  unsupported: 'This device cannot share its location. Search for your city below instead.',
} as const

type Notice = { tone: 'ok' | 'error'; text: string } | null

/** "Weather" on the Me page: pick where the Today island looks up the weather, or turn it off. */
export function WeatherSection() {
  const { weatherLocation } = useSettings()
  const uid = useId()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  const root = useRef<HTMLElement>(null)
  const { hash } = useLocation()

  // The island's "Show weather" chip links here.
  useEffect(() => {
    if (hash === '#weather') root.current?.scrollIntoView?.({ block: 'start' })
  }, [hash])

  async function choose(loc: { lat: number; lon: number; name: string }) {
    await setSettings({
      weatherLocation: { lat: roundCoord(loc.lat), lon: roundCoord(loc.lon), name: loc.name },
    })
    setResults(null)
    setQuery('')
    setNotice({ tone: 'ok', text: `Weather is on for ${loc.name}.` })
  }

  async function turnOff() {
    await setSettings({ weatherLocation: null })
    clearWeatherCache()
    setResults(null)
    setNotice({ tone: 'ok', text: 'Turned off. The saved forecast is cleared from this device.' })
  }

  function useMyLocation() {
    setNotice(null)
    if (!('geolocation' in navigator)) {
      setNotice({ tone: 'error', text: GEO_MESSAGES.unsupported })
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        void choose({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          name: CURRENT_LOCATION_NAME,
        })
      },
      (err) => {
        setLocating(false)
        const denied = err.code === 1
        setNotice({ tone: 'error', text: denied ? GEO_MESSAGES.denied : GEO_MESSAGES.unavailable })
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 },
    )
  }

  async function search(e: FormEvent) {
    e.preventDefault()
    const q = query.trim()
    if (q.length < 2) return
    setNotice(null)
    setSearching(true)
    try {
      const found = await searchPlaces(q)
      setResults(found)
      if (found.length === 0) setNotice({ tone: 'error', text: `No place found for "${q}".` })
    } catch {
      setResults(null)
      setNotice({
        tone: 'error',
        text: 'Could not search just now. Check your connection and try again.',
      })
    } finally {
      setSearching(false)
    }
  }

  return (
    <Card id="weather" ref={root}>
      <CardHeader
        title="Weather"
        subtitle="Show today's weather on the Today screen and let the sky follow it."
      />
      <div className="flex flex-col gap-4">
        <p className="text-ink" data-testid="weather-current">
          {weatherLocation ? (
            <>
              Showing weather for <strong className="font-semibold">{weatherLocation.name}</strong>.
            </>
          ) : (
            'Weather is off.'
          )}
        </p>

        <Button variant="secondary" block loading={locating} onClick={useMyLocation}>
          <MapPin aria-hidden="true" className="size-4" />
          Use my location
        </Button>

        <form onSubmit={(e) => void search(e)} className="flex flex-col gap-2" role="search">
          <label htmlFor={`${uid}-city`} className="text-sm font-medium text-ink">
            Or search for a city
          </label>
          <div className="flex gap-2">
            <TextInput
              id={`${uid}-city`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pune"
              autoComplete="off"
              enterKeyHint="search"
              maxLength={80}
              className="min-w-0 flex-1"
            />
            <Button
              type="submit"
              variant="secondary"
              loading={searching}
              disabled={query.trim().length < 2}
            >
              <Search aria-hidden="true" className="size-4" />
              Search
            </Button>
          </div>
        </form>

        {results && results.length > 0 && (
          <ul aria-label="Search results" className="flex flex-col gap-2">
            {results.map((r) => (
              <li key={`${r.lat},${r.lon},${r.name}`}>
                <button
                  type="button"
                  onClick={() => void choose(r)}
                  className="min-h-11 w-full rounded-md border border-line bg-surface-2 px-3 py-2 text-left text-sm text-ink [overflow-wrap:anywhere] hover:bg-line"
                >
                  {r.name}
                </button>
              </li>
            ))}
          </ul>
        )}

        {notice && (
          <p
            role={notice.tone === 'error' ? 'alert' : 'status'}
            className={notice.tone === 'error' ? 'text-sm text-danger' : 'text-sm text-ink-muted'}
          >
            {notice.text}
          </p>
        )}

        {weatherLocation && (
          <Button variant="ghost" block onClick={() => void turnOff()}>
            Turn off weather
          </Button>
        )}

        <p className="text-sm text-ink-muted">
          Only your location, rounded to about 1 km, is sent to Open-Meteo to get the forecast. A
          city search sends just the name you type.
        </p>
      </div>
    </Card>
  )
}
