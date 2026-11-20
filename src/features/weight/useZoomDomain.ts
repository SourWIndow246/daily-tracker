import { useCallback, useEffect, useRef, useState } from 'react'
import { isZoomed, panDomain, sameDomain, zoomAround, type Domain } from './weight.zoom'

export interface ZoomControls {
  domain: Domain
  /** factor > 1 zooms in; the day `anchor` stays put on screen. */
  zoom: (factor: number, anchor: number) => void
  /** Positive days move the window later. */
  pan: (days: number) => void
  /** Back to the window the selected range chip describes. */
  reset: () => void
  zoomed: boolean
  canZoomIn: boolean
  canZoomOut: boolean
}

const STEP = 1.6

/**
 * The visible x-domain of the chart. `home` is the window the range chip selects; whenever it changes
 * (new range, new data) the view returns to it. Gesture updates are applied at most once per frame.
 */
export function useZoomDomain(home: Domain, bounds: Domain): ZoomControls {
  const [domain, setDomain] = useState<Domain>(home)
  const [lastHome, setLastHome] = useState<Domain>(home)
  const live = useRef<Domain>(home)
  const frame = useRef(0)

  if (!sameDomain(lastHome, home)) {
    setLastHome(home)
    setDomain(home)
  }
  useEffect(() => {
    live.current = home
  }, [home])

  const schedule = useCallback(() => {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      setDomain(live.current)
    })
  }, [])
  useEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current)
    },
    [],
  )

  const zoom = useCallback(
    (factor: number, anchor: number) => {
      live.current = zoomAround(live.current, anchor, factor, bounds)
      schedule()
    },
    [bounds, schedule],
  )
  const pan = useCallback(
    (days: number) => {
      live.current = panDomain(live.current, days, bounds)
      schedule()
    },
    [bounds, schedule],
  )
  const reset = useCallback(() => {
    live.current = home
    setDomain(home)
  }, [home])

  const span = domain[1] - domain[0]
  return {
    domain,
    zoom,
    pan,
    reset,
    zoomed: isZoomed(domain, bounds),
    canZoomIn: span > 7 + 1e-9,
    canZoomOut: isZoomed(domain, bounds),
  }
}

/** Centre-anchored button steps. */
export const zoomStep = (c: ZoomControls, dir: 1 | -1): void =>
  c.zoom(dir === 1 ? STEP : 1 / STEP, (c.domain[0] + c.domain[1]) / 2)
