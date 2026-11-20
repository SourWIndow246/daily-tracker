export type WeightUnit = 'kg' | 'lb'

export const KG_PER_LB = 0.45359237

/** Manual entries outside this span (in kg) are almost certainly typos. */
export const MIN_PLAUSIBLE_KG = 20
export const MAX_PLAUSIBLE_KG = 500

const round = (n: number, places: number): number => {
  const f = 10 ** places
  return Math.round(n * f) / f
}

/** Weight in `unit` to kg, rounded to 1 g so a value typed in lb shows back as the same lb figure. */
export function toKg(value: number, unit: WeightUnit): number {
  return round(unit === 'lb' ? value * KG_PER_LB : value, 3)
}

/** Kg to `unit`, unrounded (round for display with `formatWeight`). */
export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'lb' ? kg / KG_PER_LB : kg
}

/** Weight rounded to 1 decimal in the chosen unit, as a number (for charts and maths). */
export function displayValue(kg: number, unit: WeightUnit): number {
  return round(fromKg(kg, unit), 1)
}

/** "72.4" (no unit). */
export function formatNumber(kg: number, unit: WeightUnit): string {
  return displayValue(kg, unit).toFixed(1)
}

/** "72.4 kg". */
export function formatWeight(kg: number, unit: WeightUnit): string {
  return `${formatNumber(kg, unit)} ${unit}`
}

/** "+0.4 kg", "-1.2 lb", "0.0 kg": signed difference of two kg values, shown in `unit`. */
export function formatDelta(deltaKg: number, unit: WeightUnit): string {
  const v = displayValue(deltaKg, unit)
  const sign = v > 0 ? '+' : v < 0 ? '-' : ''
  return `${sign}${Math.abs(v).toFixed(1)} ${unit}`
}

/**
 * Parses what someone typed: accepts "72.5" and "72,5", ignores spaces and a trailing unit.
 * Returns null for anything else (empty, negative, "1,234.5", "abc").
 */
export function parseNumberInput(text: string): number | null {
  const t = text.trim().replace(/\s*(kgs?|lbs?|pounds?)\.?$/i, '')
  if (!/^\d+([.,]\d+)?$|^[.,]\d+$/.test(t)) return null
  const n = Number(t.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Typed weight in `unit` to kg, or null when it is not a number or is implausible. */
export function parseWeightInput(text: string, unit: WeightUnit): number | null {
  const n = parseNumberInput(text)
  if (n === null) return null
  const kg = toKg(n, unit)
  return kg >= MIN_PLAUSIBLE_KG && kg <= MAX_PLAUSIBLE_KG ? kg : null
}

/** Message for an unusable weight field, with the limits shown in the viewer's unit. */
export function weightRangeMessage(unit: WeightUnit): string {
  const lo = Math.ceil(fromKg(MIN_PLAUSIBLE_KG, unit))
  const hi = Math.floor(fromKg(MAX_PLAUSIBLE_KG, unit))
  return `Enter a weight between ${lo} and ${hi} ${unit}.`
}
