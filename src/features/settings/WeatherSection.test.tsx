import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { getSettings, setSettings } from '@/core/settings'
import { readWeatherCache, writeWeatherCache } from '@/features/today/weather/weather.cache'
import { WeatherSection } from './WeatherSection'

const PUNE = {
  results: [
    {
      name: 'Pune',
      latitude: 18.51957,
      longitude: 73.85535,
      admin1: 'Maharashtra',
      country: 'India',
    },
    { name: 'Pune', latitude: -5.1, longitude: 119.4, country: 'Indonesia' },
  ],
}

function renderSection() {
  return render(
    <MemoryRouter>
      <WeatherSection />
    </MemoryRouter>,
  )
}

type Geo = Pick<Geolocation, 'getCurrentPosition'>
function stubGeolocation(g: Geo | undefined) {
  Object.defineProperty(navigator, 'geolocation', { value: g, configurable: true })
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  stubGeolocation(undefined)
})

describe('WeatherSection', () => {
  it('starts off, with the privacy note and no turn-off button', async () => {
    renderSection()
    expect(screen.getByRole('heading', { level: 2, name: 'Weather' })).toBeInTheDocument()
    expect(await screen.findByText('Weather is off.')).toBeInTheDocument()
    expect(
      screen.getByText(/only your location, rounded to about 1 km, is sent to open-meteo/i),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Turn off weather' })).not.toBeInTheDocument()
  })

  it('searches for a city, lists the matches and saves the pick with rounded coordinates', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(PUNE)))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    renderSection()
    const search = screen.getByRole('button', { name: 'Search' })
    expect(search).toBeDisabled()
    await user.type(screen.getByLabelText('Or search for a city'), 'Pune{Enter}')
    const list = await screen.findByRole('list', { name: 'Search results' })
    expect(list).toHaveTextContent('Pune, Maharashtra, India')
    expect(list).toHaveTextContent('Pune, Indonesia')

    await user.click(screen.getByRole('button', { name: 'Pune, Maharashtra, India' }))
    await waitFor(async () =>
      expect((await getSettings()).weatherLocation).toEqual({
        lat: 18.52,
        lon: 73.86,
        name: 'Pune, Maharashtra, India',
      }),
    )
    expect(await screen.findByTestId('weather-current')).toHaveTextContent(
      'Showing weather for Pune, Maharashtra, India.',
    )
    expect(screen.queryByRole('list', { name: 'Search results' })).not.toBeInTheDocument()
  })

  it('says so when nothing matches, and when the search fails', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({}))),
    )
    renderSection()
    await user.type(screen.getByLabelText('Or search for a city'), 'Zzzzz{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('No place found for "Zzzzz".')

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline')
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not search just now/i)
  })

  it('turns weather off and forgets the saved forecast', async () => {
    await setSettings({ weatherLocation: { lat: 18.52, lon: 73.86, name: 'Pune' } })
    writeWeatherCache({
      lat: 18.52,
      lon: 73.86,
      fetchedAt: Date.now(),
      weather: {
        kind: 'clear',
        label: 'Clear',
        code: 0,
        tempC: 20,
        feelsC: 20,
        isDay: true,
        precipitationMm: 0,
        windKmh: 1,
      },
    })
    const user = userEvent.setup()
    renderSection()
    await user.click(await screen.findByRole('button', { name: 'Turn off weather' }))
    await waitFor(async () => expect((await getSettings()).weatherLocation).toBeNull())
    expect(readWeatherCache()).toBeNull()
    expect(await screen.findByText(/saved forecast is cleared/i)).toBeInTheDocument()
    expect(screen.getByTestId('weather-current')).toHaveTextContent('Weather is off.')
  })

  it('uses the device location, rounds it, and names it "Current location"', async () => {
    stubGeolocation({
      getCurrentPosition: (ok) =>
        ok({ coords: { latitude: 18.520431, longitude: 73.856744 } } as GeolocationPosition),
    })
    const user = userEvent.setup()
    renderSection()
    await user.click(screen.getByRole('button', { name: /use my location/i }))
    await waitFor(async () =>
      expect((await getSettings()).weatherLocation).toEqual({
        lat: 18.52,
        lon: 73.86,
        name: 'Current location',
      }),
    )
  })

  it('explains a denied permission kindly and points to the city search', async () => {
    stubGeolocation({
      getCurrentPosition: (_ok, fail) =>
        fail?.({ code: 1, message: 'denied' } as GeolocationPositionError),
    })
    const user = userEvent.setup()
    renderSection()
    await user.click(screen.getByRole('button', { name: /use my location/i }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/search for your city below/i)
    expect((await getSettings()).weatherLocation).toBeNull()
  })

  it('handles a position that could not be found, and a device with no geolocation', async () => {
    stubGeolocation({
      getCurrentPosition: (_ok, fail) =>
        fail?.({ code: 2, message: 'unavailable' } as GeolocationPositionError),
    })
    const user = userEvent.setup()
    renderSection()
    await user.click(screen.getByRole('button', { name: /use my location/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not work out where you are/i)

    stubGeolocation(undefined)
    delete (navigator as { geolocation?: unknown }).geolocation
    await user.click(screen.getByRole('button', { name: /use my location/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot share its location/i)
  })
})
