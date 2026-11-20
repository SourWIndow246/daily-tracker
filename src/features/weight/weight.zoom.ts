/**
 * Pure maths for the pannable, zoomable weight chart. A domain is a [from, to] pair of day numbers
 * (days since 1970-01-01, fractions allowed while a gesture is in flight).
 */
import { WEIGHT_RANGES, type RangeId } from './weight.logic'

export type Domain = readonly [number, number]

/** The tightest zoom: one week across the chart. */
export const MIN_SPAN_DAYS = 7

/** Make bounds at least `minSpan` wide so a single day of data still has a sensible axis. */
export function normalizeBounds(bounds: Domain, minSpan = MIN_SPAN_DAYS): Domain {
  const [lo, hi] = bounds
  return hi - lo >= minSpan ? [lo, hi] : [lo, lo + minSpan]
}

/**
 * Keep `domain` inside `bounds` without changing its width where possible. The width is limited to
 * the bounds' width and to at least `minSpan` (or the bounds' width, if that is smaller).
 */
export function clampDomain(domain: Domain, bounds: Domain, minSpan = MIN_SPAN_DAYS): Domain {
  const [bLo, bHi] = normalizeBounds(bounds, minSpan)
  const max = bHi - bLo
  const span = Math.min(Math.max(domain[1] - domain[0], minSpan), max)
  const lo = Math.min(Math.max(domain[0], bLo), bHi - span)
  return [lo, lo + span]
}

/**
 * Scale the width by 1/`factor` (factor > 1 zooms in) keeping the day under `anchor` at the same
 * place on screen, then clamp.
 */
export function zoomAround(
  domain: Domain,
  anchor: number,
  factor: number,
  bounds: Domain,
  minSpan = MIN_SPAN_DAYS,
): Domain {
  if (!(factor > 0) || !Number.isFinite(factor)) return clampDomain(domain, bounds, minSpan)
  const [lo, hi] = domain
  const span = hi - lo
  const frac = span === 0 ? 0.5 : Math.min(Math.max((anchor - lo) / span, 0), 1)
  const [bLo, bHi] = normalizeBounds(bounds, minSpan)
  const next = Math.min(Math.max(span / factor, minSpan), bHi - bLo)
  const nlo = anchor - frac * next
  return clampDomain([nlo, nlo + next], bounds, minSpan)
}

/** Shift by `days` (positive moves later), clamped to the bounds. */
export function panDomain(
  domain: Domain,
  days: number,
  bounds: Domain,
  minSpan = MIN_SPAN_DAYS,
): Domain {
  return clampDomain([domain[0] + days, domain[1] + days], bounds, minSpan)
}

/** The window a range chip selects: the last N days up to `today`, clamped to the data bounds. */
export function rangeDomain(
  range: RangeId,
  today: number,
  bounds: Domain,
  minSpan = MIN_SPAN_DAYS,
): Domain {
  const [bLo, bHi] = normalizeBounds(bounds, minSpan)
  const days = WEIGHT_RANGES.find((r) => r.id === range)?.days
  if (days === null || days === undefined) return [bLo, bHi]
  const end = Math.min(Math.max(today, bLo), bHi)
  return clampDomain([end - (days - 1), end], bounds, minSpan)
}

export const sameDomain = (a: Domain, b: Domain): boolean => a[0] === b[0] && a[1] === b[1]

/** Whether the domain is narrower than the whole bounds. */
export const isZoomed = (domain: Domain, bounds: Domain, minSpan = MIN_SPAN_DAYS): boolean => {
  const [lo, hi] = normalizeBounds(bounds, minSpan)
  return domain[1] - domain[0] < hi - lo - 1e-9
}

/** Where a pointer sits across the plot area, as 0..1. */
export function plotFraction(
  clientX: number,
  rectLeft: number,
  rectWidth: number,
  plotLeft: number,
  plotRight: number,
): number {
  const width = rectWidth - plotLeft - plotRight
  if (width <= 0) return 0.5
  return Math.min(Math.max((clientX - rectLeft - plotLeft) / width, 0), 1)
}

const TICK_STEPS = [1, 2, 7, 14, 30, 61, 91, 182, 365, 730, 1461]

/** Whole-day x-axis ticks, spaced for readable labels: at most about `target` of them. */
export function dayTicks(domain: Domain, target = 5): number[] {
  const span = domain[1] - domain[0]
  const step = TICK_STEPS.find((s) => span / s <= target) ?? TICK_STEPS[TICK_STEPS.length - 1] ?? 1
  const first = Math.ceil(domain[0] / step) * step
  const out: number[] = []
  for (let t = first; t <= domain[1]; t += step) out.push(t)
  return out
}
