import { addDays, fromKey, weekRange } from '@/core/dates'
import type { DateKey } from '@/core/types'

/** Longest grid: a year of week columns. */
export const MAX_HEATMAP_WEEKS = 53
/** Shortest grid, so a brand new user still sees roughly a month. */
export const MIN_HEATMAP_WEEKS = 5

export interface HeatmapSpan {
  /** First day of the first week column. */
  start: DateKey
  /** Number of week columns, ending with the week of `today`. */
  weeks: number
}

/**
 * Where the "Your year" grid starts: the week of the first log, never more than a year back
 * and never fewer than MIN_HEATMAP_WEEKS columns. Null when nothing is logged yet.
 */
export function heatmapSpan(
  firstLog: DateKey | null,
  today: DateKey,
  weekStartsOn: 0 | 1,
): HeatmapSpan | null {
  if (!firstLog) return null
  const thisWeek = weekRange(today, weekStartsOn).from
  const firstWeek = weekRange(firstLog > today ? today : firstLog, weekStartsOn).from
  const diff = Math.round((fromKey(thisWeek).getTime() - fromKey(firstWeek).getTime()) / 6048e5)
  const weeks = Math.min(MAX_HEATMAP_WEEKS, Math.max(MIN_HEATMAP_WEEKS, diff + 1))
  return { start: addDays(thisWeek, -(weeks - 1) * 7), weeks }
}

/** Earliest key of a score map, or null when it is empty. */
export function firstLogDate(scores: Record<DateKey, number>): DateKey | null {
  let first: DateKey | null = null
  for (const d of Object.keys(scores)) if (first === null || d < first) first = d
  return first
}
