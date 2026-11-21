import type { MoodLog, SleepLog } from '@/core/types'
import { MOOD_LABELS, SLEEP_QUALITY_LABELS } from './constants'

export function moodSummary(row: Pick<MoodLog, 'mood' | 'energy'>): string {
  return `${MOOD_LABELS[row.mood - 1]} · Energy ${row.energy}`
}

export function sleepSummary(row: Pick<SleepLog, 'hours' | 'quality'>): string {
  const total = Math.round(row.hours * 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  const dur = m === 0 ? `${h} h` : h === 0 ? `${m} m` : `${h} h ${m} m`
  return `${dur} · ${SLEEP_QUALITY_LABELS[row.quality - 1]}`
}
