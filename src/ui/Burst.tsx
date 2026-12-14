import { motion, useReducedMotion } from 'motion/react'
import { useMemo } from 'react'
import { CAN_ANIMATE, EASE_OUT } from './motionTokens'

/** Repeatable 0..1 noise per index, so the burst looks scattered but renders the same every time. */
const noise = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

export interface BurstProps {
  /** CSS colours (tokens like `var(--accent)` work); dots cycle through them. */
  colors: readonly string[]
  /** How far the dots travel, in px: [min, max]. */
  radius?: readonly [number, number]
  /** Number of dots. */
  count?: number
  /** Dot size in px. */
  size?: number
  /** Seconds before the burst starts (to land on another animation's peak). */
  delay?: number
  /** Called when the burst has finished, so the parent can unmount it. */
  onDone?: () => void
}

/**
 * A one-shot ring of dots flying outward from the centre of its positioned parent. Celebration
 * moments only (streak milestones, a finished day). Never blocks taps; renders nothing under
 * reduced motion or in tests.
 */
export function Burst({
  colors,
  radius = [28, 44],
  count = 12,
  size = 6,
  delay = 0,
  onDone,
}: BurstProps) {
  const reduce = useReducedMotion()
  const [min, max] = radius
  const dots = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        // Even angles with a little jitter so it does not look stamped.
        const angle = (i / count) * Math.PI * 2 + ((noise(i + 1) - 0.5) * 16 * Math.PI) / 180
        const r = min + noise(i + 101) * (max - min)
        return { x: Math.cos(angle) * r, y: Math.sin(angle) * r, color: colors[i % colors.length] }
      }),
    [count, min, max, colors],
  )
  if (reduce || !CAN_ANIMATE || colors.length === 0) return null
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 grid place-items-center"
    >
      {dots.map((d, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full"
          style={{ width: size, height: size, background: d.color }}
          initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
          animate={{ x: d.x, y: d.y, scale: 0.4, opacity: 0 }}
          transition={{ duration: 0.5, ease: EASE_OUT, delay }}
          onAnimationComplete={i === 0 ? onDone : undefined}
        />
      ))}
    </span>
  )
}
