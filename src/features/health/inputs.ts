import type { DateKey, MoodLog, SleepLog, Workout } from '@/core/types'
import { hoursBetween } from '@/core/dates'
import type { WorkoutDraft } from './workoutForm'

export function toMoodInput(
  date: DateKey,
  d: { mood: number; energy: number; tags: string[]; note: string },
) {
  return {
    date,
    mood: d.mood as MoodLog['mood'],
    energy: d.energy as MoodLog['energy'],
    tags: d.tags,
    // undefined (not left out) so clearing the note on an existing entry removes it.
    note: d.note.trim() || undefined,
  }
}

export function toSleepInput(
  date: DateKey,
  d: { bedTime: string; wakeTime: string; quality: number },
) {
  return {
    date,
    bedTime: d.bedTime,
    wakeTime: d.wakeTime,
    hours: hoursBetween(d.bedTime, d.wakeTime),
    quality: d.quality as SleepLog['quality'],
    // A night the person saves is theirs: a later Health Connect sync must not overwrite it.
    source: 'manual' as const,
  }
}

export function toWorkoutInput(date: DateKey, d: WorkoutDraft) {
  return {
    date,
    type: d.type.trim(),
    minutes: d.minutes,
    intensity: d.intensity as Workout['intensity'],
    ...(d.note?.trim() ? { note: d.note.trim() } : {}),
  }
}
