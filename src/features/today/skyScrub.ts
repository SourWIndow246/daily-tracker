/** Pure maths for scrubbing the sky: drag distance and key steps to a minute of the day. */

export const DAY_MINUTES = 24 * 60
/** Dragging across the whole island previews this many minutes. */
export const MINUTES_PER_ISLAND = 12 * 60
/** Left / Right arrow step. */
export const KEY_STEP_MINUTES = 30

/** Wraps any number of minutes into 0..1439. */
export function wrapMinute(m: number): number {
  return ((m % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES
}

/** Drag right to move forward in time (the sun travels left to right). */
export function minuteFromDrag(startMinute: number, dx: number, width: number): number {
  if (width <= 0) return wrapMinute(startMinute)
  return wrapMinute(startMinute + (dx / width) * MINUTES_PER_ISLAND)
}

export function stepMinute(minute: number, dir: 1 | -1): number {
  return wrapMinute(minute + dir * KEY_STEP_MINUTES)
}

/** Signed minutes from `from` to `to` going the short way round the clock, in (-720, 720]. */
export function shortestDelta(from: number, to: number): number {
  let d = wrapMinute(to) - wrapMinute(from)
  if (d > DAY_MINUTES / 2) d -= DAY_MINUTES
  if (d <= -DAY_MINUTES / 2) d += DAY_MINUTES
  return d
}

/** "6:40 pm" */
export function formatMinute(minute: number): string {
  const m = Math.floor(wrapMinute(minute))
  const h = Math.floor(m / 60)
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

/** Parallax offset -1..1 for a horizontal position inside a box (pointer or drag). */
export function parallaxFromOffset(offset: number, width: number): number {
  if (width <= 0) return 0
  return Math.max(-1, Math.min(1, offset / (width / 2)))
}
