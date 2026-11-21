import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useReducedMotion } from 'motion/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as haptics from '@/core/haptics'
import { DateIsland } from '../DateIsland'
import type { WeatherNow } from './weather.logic'

vi.mock('@/core/haptics', () => ({ select: vi.fn(), tap: vi.fn() }))
vi.mock('motion/react', async (orig) => ({
  ...(await orig<typeof import('motion/react')>()),
  useReducedMotion: vi.fn(() => false),
}))
// The test build switches animation off; these tests are about the animated scene.
vi.mock('@/ui/motionTokens', async (orig) => ({
  ...(await orig<typeof import('@/ui/motionTokens')>()),
  CAN_ANIMATE: true,
}))

const now = (h: number) => new Date(2026, 10, 20, h, 0, 0)
const base: WeatherNow = {
  kind: 'rain',
  label: 'Light rain',
  code: 61,
  tempC: 24,
  feelsC: 26,
  isDay: true,
  precipitationMm: 1,
  windKmh: 5,
}
const w = (kind: WeatherNow['kind']): WeatherNow => ({ ...base, kind })

function renderIsland(kind: WeatherNow['kind'], h = 12, hidden = false) {
  return render(
    <DateIsland
      date="2026-11-20"
      isToday
      now={now(h)}
      weather={w(kind)}
      weatherPlace="Pune"
      hidden={hidden}
    />,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(useReducedMotion).mockReturnValue(false)
})

describe('animated weather scene', () => {
  it('animates falling rain with a handful of elements', () => {
    const { container } = renderIsland('rain')
    const drops = container.querySelectorAll('.island-rain')
    expect(drops.length).toBeGreaterThan(5)
    expect(drops.length).toBeLessThan(40)
  })

  it('animates snow and drizzle', () => {
    const snow = renderIsland('snow')
    expect(snow.container.querySelectorAll('.island-snow').length).toBeGreaterThan(5)
    snow.unmount()
    const drizzle = renderIsland('drizzle')
    expect(drizzle.container.querySelectorAll('.island-drizzle').length).toBeGreaterThan(5)
  })

  it('flashes once per cycle in a thunderstorm and only there', () => {
    const storm = renderIsland('thunder', 23)
    expect(storm.container.querySelectorAll('.island-flash')).toHaveLength(1)
    storm.unmount()
    const rain = renderIsland('rain')
    expect(rain.container.querySelector('.island-flash')).toBeNull()
  })

  it('marks the island paused while the tab is hidden, so the CSS stops every animation', () => {
    renderIsland('thunder', 23, true)
    expect(screen.getByTestId('date-island')).toHaveAttribute('data-paused', 'true')
  })

  it('draws still pictures, with no flash and no moving elements, when motion is reduced', () => {
    vi.mocked(useReducedMotion).mockReturnValue(true)
    for (const kind of ['rain', 'drizzle', 'snow', 'thunder'] as const) {
      const { container, unmount } = renderIsland(kind)
      expect(container.querySelector('.island-flash'), kind).toBeNull()
      expect(
        container.querySelector('.island-rain, .island-drizzle, .island-snow'),
        kind,
      ).toBeNull()
      expect(container.querySelector(`[data-weather-layer="${kind}"]`), kind).not.toBeNull()
      unmount()
    }
  })

  it('keeps clouds drifting only by CSS class, which reduced motion switches off', () => {
    const { container } = renderIsland('cloudy')
    expect(
      container.querySelectorAll('[data-weather-layer="clouds"] .island-anim').length,
    ).toBeGreaterThan(3)
  })
})

describe('weather and the sky scrub', () => {
  it('hides the weather chip while dragging and brings it back on release', () => {
    renderIsland('rain')
    const el = screen.getByTestId('date-island')
    el.getBoundingClientRect = () =>
      ({ width: 360, height: 168, left: 0, top: 0, right: 360, bottom: 168, x: 0, y: 0 }) as DOMRect
    const chip = screen.getByTestId('island-weather')
    expect(chip).toHaveClass('opacity-100')
    fireEvent.pointerDown(el, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 80 })
    fireEvent.pointerMove(el, { pointerId: 1, pointerType: 'touch', clientX: 160, clientY: 80 })
    expect(el).toHaveAttribute('data-scrubbing', 'true')
    expect(chip).toHaveClass('opacity-0')
    // The scene follows the scrubbed time but keeps the weather.
    expect(el).toHaveAttribute('data-weather', 'rain')
    fireEvent.pointerUp(el, { pointerId: 1, pointerType: 'touch', clientX: 160, clientY: 80 })
    expect(chip).toHaveClass('opacity-100')
  })

  it('does not treat a press on the Show weather chip as a tap on the island', async () => {
    const onOpen = vi.fn()
    const user = userEvent.setup()
    render(
      <DateIsland
        date="2026-11-20"
        isToday
        now={now(12)}
        weatherPrompt={{ onOpen, onDismiss: vi.fn() }}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Show weather' }))
    expect(onOpen).toHaveBeenCalled()
    expect(haptics.tap).not.toHaveBeenCalled()
  })
})
