import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { cn } from './cn'
import { spring } from './motionTokens'

export interface RingSegment {
  /** 0..1 fill of this segment. */
  done: number
}

export interface ProgressRingProps {
  value: number
  max?: number
  /** Accessible name, e.g. "Day complete". */
  label: string
  /** Diameter in px. */
  size?: number
  strokeWidth?: number
  /** Soft accent-tinted disc behind the number. */
  halo?: boolean
  /** Drawn in the surrounding text colour, for a ring that sits on a picture. */
  onSky?: boolean
  /**
   * Split the ring into equal arcs that each fill on their own. `value`/`max` still drive the
   * accessible value; the arcs are purely visual.
   */
  segments?: readonly RingSegment[]
  /** Fill from empty when first shown. Default false: draw the ring filled and animate only later changes. */
  animateMount?: boolean
  /** Alias of `animateMount`. */
  animateIn?: boolean
  /** Skip the progressbar role (use when a wrapping button already carries the name). */
  decorative?: boolean
  /** Content centred inside the ring (keep it short). */
  children?: ReactNode
  className?: string
}

/** Gap between segments, in degrees. */
const GAP_DEG = 14

/** Circular progress. The fill springs from its previous value unless reduced motion is on. */
export function ProgressRing({
  value,
  max = 1,
  label,
  size = 96,
  strokeWidth = 8,
  halo,
  onSky,
  segments,
  animateMount,
  animateIn,
  decorative,
  children,
  className,
}: ProgressRingProps) {
  const fromEmpty = animateMount ?? animateIn ?? false
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0
  const r = (size - strokeWidth) / 2
  const c = 2 * Math.PI * r
  const reduce = useReducedMotion()
  const transition = reduce ? { duration: 0 } : spring.gentle
  const a11y = decorative
    ? { 'aria-hidden': true as const }
    : {
        role: 'progressbar',
        'aria-label': label,
        'aria-valuemin': 0,
        'aria-valuemax': max,
        'aria-valuenow': Math.min(value, max),
      }
  const n = segments?.length ?? 0
  const track = onSky ? 'stroke-current opacity-25' : 'stroke-line/70'
  const fill = onSky ? 'stroke-current' : 'stroke-accent'
  const slot = n > 0 ? 360 / n : 360
  const arc = n > 1 ? (slot - GAP_DEG) / 360 : 1 // fraction of the circle one segment spans
  return (
    <div
      {...a11y}
      className={cn('relative inline-flex items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      {halo && (
        <span
          aria-hidden="true"
          className="absolute rounded-full bg-accent/10 shadow-inset"
          style={{ inset: strokeWidth }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
        className="relative -rotate-90"
      >
        {n > 1 ? (
          segments?.map((s, i) => {
            const rotate = i * slot + GAP_DEG / 2
            const done = Math.min(1, Math.max(0, s.done))
            return (
              <g key={i} transform={`rotate(${rotate} ${size / 2} ${size / 2})`}>
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={`${arc * c} ${c}`}
                  className={track}
                />
                <motion.circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  initial={fromEmpty ? { pathLength: 0, opacity: 0 } : false}
                  animate={{ pathLength: arc * done, opacity: done > 0 ? 1 : 0 }}
                  transition={reduce ? { duration: 0 } : { ...spring.gentle, delay: i * 0.05 }}
                  className={fill}
                />
              </g>
            )
          })
        ) : (
          <>
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              strokeWidth={strokeWidth}
              className={track}
            />
            <motion.circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={c}
              initial={fromEmpty ? { strokeDashoffset: c } : false}
              animate={{ strokeDashoffset: c * (1 - ratio) }}
              transition={transition}
              className={fill}
            />
          </>
        )}
      </svg>
      {children && (
        <div className="tabular absolute inset-0 flex items-center justify-center text-center font-medium">
          {children}
        </div>
      )}
    </div>
  )
}
