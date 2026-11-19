import type { DateKey, MoodLog, SleepLog, Workout } from '@/core/types'
import { hoursBetween } from '@/core/dates'
import type { MoodDraft } from './MoodFields'
import type { SleepDraft } from './SleepFields'
import type { WorkoutDraft } from './workoutForm'

export function toMoodInput(date: DateKey, d: MoodDraft & { mood: number }) {
  return {
    date,
    mood: d.mood as MoodLog['mood'],
    energy: d.energy as MoodLog['energy'],
    tags: d.tags,
    ...(d.note.trim() ? { note: d.note.trim() } : {}),
  }
}

export function toSleepInput(date: DateKey, d: SleepDraft) {
  return {
    date,
    bedTime: d.bedTime,
    wakeTime: d.wakeTime,
    hours: hoursBetween(d.bedTime, d.wakeTime),
    quality: d.quality as SleepLog['quality'],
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
