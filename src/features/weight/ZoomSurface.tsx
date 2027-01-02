import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import type { ZoomControls } from './useZoomDomain'
import { plotFraction } from './weight.zoom'

/** Pixels the chart reserves left (y-axis) and right of the plot area. */
export const PLOT_LEFT = 36
export const PLOT_RIGHT = 24
const SLOP = 6

interface Props {
  controls: ZoomControls
  children: ReactNode
}

/**
 * Pointer handling for the chart: pinch / ctrl+wheel to zoom, drag or sideways wheel to pan. A plain
 * vertical wheel is left to the page so scrolling past the chart never gets stuck. touch-action is pan-y, so the
 * browser keeps vertical page scrolling and only horizontal drags and pinches reach us. Keyboard
 * users get the +, - and Reset buttons next to the chart (this surface sits inside the chart's aria-hidden figure).
 */
export function ZoomSurface({ controls, children }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const latest = useRef(controls)
  useEffect(() => {
    latest.current = controls
  })
  const pts = useRef(new Map<number, { x: number; startX: number }>())
  const pinch = useRef<number | null>(null)
  const dragging = useRef(false)

  const dayAt = (clientX: number): number => {
    const r = ref.current?.getBoundingClientRect()
    const [lo, hi] = latest.current.domain
    if (!r) return (lo + hi) / 2
    return lo + plotFraction(clientX, r.left, r.width, PLOT_LEFT, PLOT_RIGHT) * (hi - lo)
  }
  const daysPerPx = (): number => {
    const r = ref.current?.getBoundingClientRect()
    const w = (r?.width ?? 0) - PLOT_LEFT - PLOT_RIGHT
    const [lo, hi] = latest.current.domain
    return w > 0 ? (hi - lo) / w : 0
  }

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const c = latest.current
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault()
        c.pan(e.deltaX * daysPerPx())
        return
      }
      // A plain vertical wheel scrolls the page as usual. Zoom only on ctrl/cmd + wheel, which is
      // also what a trackpad pinch arrives as (small deltas); a mouse wheel's ctrl steps are larger.
      if (e.deltaY === 0 || !(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      const k = Math.abs(e.deltaY) < 20 ? 0.01 : 0.0025
      c.zoom(Math.exp(-e.deltaY * k), dayAt(e.clientX))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const spread = (): number => {
    const [a, b] = [...pts.current.values()]
    return a && b ? Math.abs(a.x - b.x) : 0
  }

  function down(e: PointerEvent) {
    pts.current.set(e.pointerId, { x: e.clientX, startX: e.clientX })
    if (pts.current.size === 2) {
      pinch.current = spread()
      dragging.current = true
      ref.current?.setPointerCapture?.(e.pointerId)
    }
  }
  function move(e: PointerEvent) {
    const p = pts.current.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x
    p.x = e.clientX
    if (pts.current.size >= 2) {
      const s = spread()
      const prev = pinch.current
      if (prev && s > 0) {
        const [a, b] = [...pts.current.values()]
        const mid = ((a?.x ?? 0) + (b?.x ?? 0)) / 2
        latest.current.zoom(s / prev, dayAt(mid))
      }
      pinch.current = s
      return
    }
    if (!dragging.current) {
      if (Math.abs(e.clientX - p.startX) < SLOP) return
      dragging.current = true
      // Capture only once it is really a drag, so plain taps still reach the chart's tooltip.
      try {
        ref.current?.setPointerCapture?.(e.pointerId)
      } catch {
        /* pointer already gone */
      }
      return
    }
    latest.current.pan(-dx * daysPerPx())
  }
  function up(e: PointerEvent) {
    pts.current.delete(e.pointerId)
    pinch.current = null
    if (pts.current.size === 0) dragging.current = false
    else {
      // Continue as a one-finger pan from the finger left behind.
      for (const v of pts.current.values()) v.startX = v.x
    }
  }
  return (
    <div
      ref={ref}
      data-testid="weight-chart-surface"
      className="touch-pan-y select-none"
      style={{ touchAction: 'pan-y', cursor: controls.zoomed ? 'grab' : undefined }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {children}
    </div>
  )
}
