export interface WorkoutDraft {
  type: string
  minutes: number
  intensity: number
  note?: string
}

export type WorkoutErrors = Partial<Record<'type' | 'minutes' | 'intensity', string>>

/** Returns field errors; an empty object means the draft is valid. */
export function validateWorkout(d: WorkoutDraft): WorkoutErrors {
  const errors: WorkoutErrors = {}
  if (!d.type.trim()) errors.type = 'Pick a type of workout.'
  if (!Number.isInteger(d.minutes) || d.minutes < 1) errors.minutes = 'Enter at least 1 minute.'
  if (![1, 2, 3].includes(d.intensity)) errors.intensity = 'Pick an intensity.'
  return errors
}
