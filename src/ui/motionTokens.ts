/** Shared motion vocabulary: quick, calm, ease-out or critically-damped springs. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const

export const spring = {
  /** Small controls: chips, indicators, toggles. */
  snappy: { type: 'spring', stiffness: 460, damping: 34 },
  /** Larger surfaces: sheets, rings, bars. */
  gentle: { type: 'spring', stiffness: 220, damping: 28 },
} as const

export const DURATION = { fast: 0.16, base: 0.24, slow: 0.4 } as const

/** Rise distance (px) for entrances. */
export const RISE = 8

/**
 * False under Vitest so counters and tickers render their final value synchronously.
 * Real browsers always animate (reduced motion is handled per component).
 */
export const CAN_ANIMATE = import.meta.env.MODE !== 'test'
