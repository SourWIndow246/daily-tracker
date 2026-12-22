import type { DateKey, Nap, SleepLog } from '@/core/types'

/** Nap lengths offered as one-tap choices, in minutes. */
export const NAP_PRESETS = [20, 30, 45, 60, 90] as const
export const DEFAULT_NAP = 30
export const NAP_STEP = 5
/** The form's ceiling (6 h). The schema allows up to 12 h. */
export const MAX_NAP = 360

/** Minutes as "20 m", "1 h" or "1 h 35 m". */
export function fmtMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return m === 0 && h > 0 ? `${h} h` : h === 0 ? `${m} m` : `${h} h ${m} m`
}

export function napMinutesByDate(naps: readonly Nap[]): Map<DateKey, number> {
  const out = new Map<DateKey, number>()
  for (const n of naps) out.set(n.date, (out.get(n.date) ?? 0) + n.minutes)
  return out
}

/**
 * Nights with the same day's naps added to `hours`, for totals and charts only: never save these
 * rows. A day with a nap but no logged night is left out, so it cannot read as a very short night.
 */
export function withNaps(nights: readonly SleepLog[], naps: readonly Nap[]): SleepLog[] {
  const minutes = napMinutesByDate(naps)
  return nights.map((n) => {
    const extra = minutes.get(n.date)
    if (!extra) return n
    return { ...n, hours: Math.min(24, Math.round((n.hours + extra / 60) * 100) / 100) }
  })
}
