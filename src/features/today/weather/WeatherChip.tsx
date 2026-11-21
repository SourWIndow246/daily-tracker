import type { CSSProperties, PointerEvent } from 'react'
import { CloudSun, X } from 'lucide-react'
import type { SkyPalette } from '../sky'
import { weatherAria, weatherLine, type WeatherNow } from './weather.logic'

/** The island owns drags and taps; a press on these controls must not start one. */
const keep = (e: PointerEvent) => e.stopPropagation()

const chipClass =
  'absolute top-3 right-3 max-w-[46%] rounded-2xl px-2.5 py-1.5 text-right text-xs leading-4 transition-opacity duration-150 lg:top-4 lg:right-4 lg:max-w-[36%] lg:text-sm lg:leading-5 motion-reduce:transition-none'

/**
 * "24° · Light rain" over the place, top right of the island, on the same dark scrim as the date
 * text so it reads on every sky. Feels-like and the place are in the screen-reader sentence. The place wraps; it is never cut off. Hidden while the sky is being scrubbed, when the
 * time chip takes this corner.
 */
export function WeatherChip({
  weather,
  place,
  palette: p,
  hidden,
}: {
  weather: WeatherNow
  place: string
  palette: SkyPalette
  hidden: boolean
}) {
  const full = weatherAria(weather, place)
  return (
    <div
      data-testid="island-weather"
      data-kind={weather.kind}
      className={`${chipClass} pointer-events-none ${hidden ? 'opacity-0' : 'opacity-100'}`}
      style={{ backgroundColor: `${p.scrim}e6`, color: p.text } as CSSProperties}
    >
      <p className="sr-only">{full}</p>
      <div aria-hidden="true">
        <p className="font-semibold tabular-nums">{weatherLine(weather)}</p>
        <p className="[overflow-wrap:anywhere]">{place}</p>
      </div>
    </div>
  )
}

/** A quiet invitation, shown only while no location is set. Dismissible for good. */
export function WeatherPromptChip({
  palette: p,
  hidden,
  onOpen,
  onDismiss,
}: {
  palette: SkyPalette
  hidden: boolean
  onOpen: () => void
  onDismiss: () => void
}) {
  return (
    <div
      data-testid="island-weather-prompt"
      className={`${chipClass} flex items-center gap-0.5 p-0.5 ${hidden ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      style={{ backgroundColor: `${p.scrim}e6`, color: p.text } as CSSProperties}
      onPointerDown={keep}
      onPointerUp={keep}
    >
      <button
        type="button"
        onClick={onOpen}
        tabIndex={hidden ? -1 : 0}
        className="inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-full py-1 pr-2 pl-2.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-white/90 focus-visible:outline-none lg:text-sm"
      >
        <CloudSun aria-hidden="true" className="size-4 shrink-0" />
        Show weather
      </button>
      <button
        type="button"
        aria-label="Dismiss weather prompt"
        onClick={onDismiss}
        tabIndex={hidden ? -1 : 0}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-white/90 focus-visible:outline-none"
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  )
}
