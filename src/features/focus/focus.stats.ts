import { weekRange } from '@/core/dates'
import type { DateKey } from '@/core/types'

/** The fields of a focus session the stats need (the stored row has more). */
export interface SessionLike {
  date: DateKey
  minutes: number
  taskId: string | null
}

export interface FocusTotals {
  today: number
  week: number
}

export function totals(
  sessions: readonly SessionLike[],
  today: DateKey,
  weekStartsOn: 0 | 1,
): FocusTotals {
  const { from, to } = weekRange(today, weekStartsOn)
  let t = 0
  let w = 0
  for (const s of sessions) {
    if (s.date === today) t += s.minutes
    if (s.date >= from && s.date <= to) w += s.minutes
  }
  return { today: t, week: w }
}

/** Total focused minutes per task id (free sessions are left out). */
export function perTask(sessions: readonly SessionLike[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of sessions) {
    if (s.taskId !== null) m.set(s.taskId, (m.get(s.taskId) ?? 0) + s.minutes)
  }
  return m
}

/** "0 min", "50 min", "3 h", "3 h 20 min". */
export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r === 0 ? `${h} h` : `${h} h ${r} min`
}
