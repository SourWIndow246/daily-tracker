export const DEFAULT_TAGS = [
  'work',
  'family',
  'exercise',
  'social',
  'sick',
  'stressed',
  'outdoors',
] as const

export const MOOD_LABELS = ['Rough', 'Low', 'Okay', 'Good', 'Great'] as const
export const ENERGY_LABELS = ['Drained', 'Low', 'Steady', 'Good', 'High'] as const
export const SLEEP_QUALITY_LABELS = ['Poor', 'Fair', 'Okay', 'Good', 'Excellent'] as const
export const INTENSITY_LABELS = ['Light', 'Moderate', 'Hard'] as const

export const WORKOUT_TYPES = ['Walk', 'Run', 'Gym', 'Yoga', 'Cycle', 'Sport', 'Other'] as const

export const DEFAULT_BED = '23:00'
export const DEFAULT_WAKE = '07:00'

export const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: 'Year' },
] as const
export type RangeDays = (typeof RANGES)[number]['days']

/** Charts need at least this many logged days before they say anything useful. */
export const MIN_TREND_DAYS = 7
