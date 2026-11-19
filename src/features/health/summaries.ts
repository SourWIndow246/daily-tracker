import type { MoodLog, SleepLog } from '@/core/types'
import { MOOD_LABELS, SLEEP_QUALITY_LABELS } from './constants'

export function moodSummary(row: Pick<MoodLog, 'mood' | 'energy'>): string {
  return `${MOOD_LABELS[row.mood - 1]} · Energy ${row.energy}`
}

export function sleepSummary(row: Pick<SleepLog, 'hours' | 'quality'>): string {
  return `${Number(row.hours.toFixed(1))} h · ${SLEEP_QUALITY_LABELS[row.quality - 1]}`
}
