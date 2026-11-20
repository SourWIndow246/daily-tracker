/** Shared motion vocabulary: quick, calm, ease-out or critically-damped springs. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const
/** Gentle expo-out for hero entrances (fade + rise). */
export const EASE_EXPO = [0.16, 1, 0.3, 1] as const
/** For exits: starts gently, leaves quickly. */
export const EASE_IN = [0.4, 0, 1, 1] as const

export const spring = {
  /** Small controls: chips, indicators, toggles. */
  snappy: { type: 'spring', stiffness: 460, damping: 34 },
  /** Larger surfaces: sheets, rings, bars. */
  gentle: { type: 'spring', stiffness: 220, damping: 28 },
  /** Sheets and big surfaces entering from off-screen: no overshoot. */
  sheet: { type: 'spring', stiffness: 380, damping: 40, mass: 0.9 },
  /** Playful pops (check-off, selected face): a hint of overshoot. */
  bouncy: { type: 'spring', stiffness: 520, damping: 22 },
} as const

export const DURATION = { instant: 0.1, fast: 0.16, base: 0.24, slow: 0.4 } as const

/** Seconds between staggered siblings. */
export const STAGGER = 0.04

/** Scale while a control is pressed (`whileTap={{ scale: PRESS }}`). */
export const PRESS = 0.97

/** Rise distance (px) for entrances. */
export const RISE = 8

/**
 * False under Vitest so counters and tickers render their final value synchronously.
 * Real browsers always animate (reduced motion is handled per component).
 */
export const CAN_ANIMATE = import.meta.env.MODE !== 'test'
