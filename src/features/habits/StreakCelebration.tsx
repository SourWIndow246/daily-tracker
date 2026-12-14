import { Component, Suspense, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { getStreakMedal, resetStreakMedal } from './medalLoader'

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
  // Centred on screen, a little above the middle: the badge sits near the top of its card, so
  // anchoring to it put the medal over the next card instead of making it the moment.
  return {
    left: Math.max((window.innerWidth - SIZE) / 2, MARGIN),
    top: Math.max(window.innerHeight * 0.4 - SIZE / 2, MARGIN),
  }
}

/**
 * Floating medal over a streak badge. Portalled to the body so no card or list clips it, and
 * centred on screen when it starts. Purely decorative: aria-hidden and never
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
  const [StreakMedal] = useState(getStreakMedal)
  if (!pos) return null
  return createPortal(
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-[70]"
      style={{ left: pos.left, top: pos.top, width: SIZE, height: SIZE }}
    >
      <MedalBoundary
        onFail={() => {
          resetStreakMedal()
          onDone()
        }}
      >
        <Suspense fallback={null}>
          <StreakMedal label={label} onDone={onDone} onUnavailable={onDone} />
        </Suspense>
      </MedalBoundary>
    </div>,
    document.body,
  )
}
