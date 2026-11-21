import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DateIsland } from '../DateIsland'
import { WEATHER_KINDS, type WeatherNow } from './weather.logic'

vi.mock('motion/react', async (orig) => ({
  ...(await orig<typeof import('motion/react')>()),
  useReducedMotion: vi.fn(() => false),
}))

const now = (h: number) => new Date(2026, 10, 20, h, 0, 0)
const rain: WeatherNow = {
  kind: 'rain',
  label: 'Light rain',
  code: 61,
  tempC: 24.4,
  feelsC: 27.2,
  isDay: true,
  precipitationMm: 0.4,
  windKmh: 9,
}

function island(w: WeatherNow | null, h = 12, extra: Record<string, unknown> = {}) {
  return render(
    <DateIsland
      date="2026-11-20"
      isToday
      now={now(h)}
      weather={w}
      weatherPlace="Pune"
      {...extra}
    />,
  )
}

describe('DateIsland weather', () => {
  it('shows nothing extra without weather', () => {
    island(null)
    expect(screen.queryByTestId('island-weather')).not.toBeInTheDocument()
    expect(screen.getByTestId('date-island')).toHaveAttribute('data-weather', 'clear')
  })

  it('shows the temperature, label and place as real text, with feels-like for screen readers', () => {
    island(rain)
    expect(screen.getByText('24° · Light rain')).toBeInTheDocument()
    expect(screen.getByText('Pune')).toBeInTheDocument()
    expect(screen.getByText('Weather in Pune: Light rain, 24°, feels like 27°')).toBeInTheDocument()
    expect(screen.getByTestId('date-island')).toHaveAttribute('data-weather', 'rain')
  })

  it('wraps a long place name instead of cutting it off', () => {
    const long = 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch, Wales, United Kingdom'
    render(
      <DateIsland date="2026-11-20" isToday now={now(12)} weather={rain} weatherPlace={long} />,
    )
    const place = screen.getByText(long)
    expect(place.className).toContain('overflow-wrap:anywhere')
    expect(place.className).not.toMatch(/truncate|line-clamp|text-ellipsis/)
  })

  it.each(WEATHER_KINDS)('draws a scene for %s that never takes the pointer', (kind) => {
    const w: WeatherNow = { ...rain, kind }
    const { container } = island(w)
    expect(screen.getByTestId('date-island')).toHaveAttribute('data-weather', kind)
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg?.parentElement).toHaveClass('pointer-events-none')
    // Weather text is outside the hidden scene.
    expect(screen.getByTestId('island-weather')).not.toHaveAttribute('aria-hidden')
  })

  it('draws the layers for each kind', () => {
    const layers = (kind: WeatherNow['kind']) => {
      const { container, unmount } = island({ ...rain, kind })
      const found = [...container.querySelectorAll('[data-weather-layer]')].map((e) =>
        e.getAttribute('data-weather-layer'),
      )
      unmount()
      return found
    }
    expect(layers('clear')).toEqual([])
    expect(layers('partly-cloudy')).toEqual(['clouds'])
    expect(layers('cloudy')).toEqual(['clouds'])
    expect(layers('fog')).toEqual(['fog'])
    expect(layers('drizzle')).toEqual(['clouds', 'drizzle'])
    expect(layers('rain')).toEqual(['clouds', 'rain'])
    expect(layers('snow')).toEqual(['clouds', 'snow'])
    expect(layers('thunder')).toEqual(['clouds', 'thunder'])
  })

  it('offers a quiet Show weather chip only while there is no weather, and can dismiss it', async () => {
    const onOpen = vi.fn()
    const onDismiss = vi.fn()
    const user = userEvent.setup()
    const { rerender } = island(null, 12, { weatherPrompt: { onOpen, onDismiss } })
    await user.click(screen.getByRole('button', { name: 'Show weather' }))
    expect(onOpen).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Dismiss weather prompt' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
    // Pressing the chip is not a tap on the island.
    expect(screen.getByTestId('date-island')).toBeInTheDocument()

    rerender(
      <DateIsland
        date="2026-11-20"
        isToday
        now={now(12)}
        weather={rain}
        weatherPlace="Pune"
        weatherPrompt={{ onOpen, onDismiss }}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Show weather' })).not.toBeInTheDocument()
  })

  it('keeps the slider and the time scrub working with weather on', () => {
    island(rain)
    expect(screen.getByRole('slider', { name: /sky preview/i })).toHaveAttribute(
      'aria-valuetext',
      '12:00 pm',
    )
  })

  it('hides the sun behind cloud and the stars at night', () => {
    island({ ...rain, kind: 'thunder' }, 23)
    expect(screen.getByTestId('scene-body')).toHaveAttribute('opacity', '0.12')
  })
})
