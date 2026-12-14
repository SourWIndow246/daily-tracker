import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// Separate chunk: three.js must never land in the main bundle.
const StreakMedal = lazy(() => import('./StreakMedal'))

const SIZE = 160
const MARGIN = 8

/** Swallows a failed chunk load or render so the celebration degrades to the burst and toast. */
class MedalBoundary extends Component<
  { onFail: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onFail()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function place(anchor: HTMLElement | null): { left: number; top: number } | null {
  if (!anchor) return null
  const r = anchor.getBoundingClientRect()
  const left = Math.min(
    Math.max(r.left + r.width / 2 - SIZE / 2, MARGIN),
    window.innerWidth - SIZE - MARGIN,
  )
  const above = r.top - SIZE - 4
  return { left, top: above >= MARGIN ? above : r.bottom + 4 }
}

/**
 * Floating medal over a streak badge. Portalled to the body so no card or list clips it, and
 * placed from the badge's position when it mounts. Purely decorative: aria-hidden and never
 * takes a tap; the toast is the accessible announcement.
 */
export function StreakCelebration({
  anchor,
  label,
  onDone,
}: {
  anchor: HTMLElement | null
  label: string
  onDone: () => void
}) {
  // Placed once from the badge's position at the moment the celebration starts.
  const [pos] = useState(() => place(anchor))
  if (!pos) return null
  return createPortal(
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-[70]"
      style={{ left: pos.left, top: pos.top, width: SIZE, height: SIZE }}
    >
      <MedalBoundary onFail={onDone}>
        <Suspense fallback={null}>
          <StreakMedal label={label} onDone={onDone} onUnavailable={onDone} />
        </Suspense>
      </MedalBoundary>
    </div>,
    document.body,
  )
}
