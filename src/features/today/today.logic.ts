export function greetingFor(hour: number, name: string): string {
  const base = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const n = name.trim()
  return n ? `${base}, ${n}` : base
}

export type DayPartId = 'habits' | 'mood' | 'sleep' | 'water' | 'journal'

export interface DayProgressInput {
  habitsDue: number
  habitsDone: number
  mood: boolean
  sleep: boolean
  water: boolean
  journal: boolean
}

export interface DayPart {
  id: DayPartId
  label: string
  /** 0..1. Habits are fractional; the rest are 0 or 1. */
  done: number
  complete: boolean
  /** Partial progress worth naming, e.g. "2 of 5" habits. */
  detail?: string
}

const PART_LABEL: Record<DayPartId, string> = {
  habits: 'Habits',
  mood: 'Mood',
  sleep: 'Sleep',
  water: 'Water',
  journal: 'Journal',
}

/** What counts toward the day ring. Habits only count when some are due. */
export function dayParts(i: DayProgressInput): DayPart[] {
  const part = (id: DayPartId, done: number): DayPart => ({
    id,
    label: PART_LABEL[id],
    done,
    complete: done >= 1,
  })
  const parts: DayPart[] = []
  if (i.habitsDue > 0)
    parts.push({
      ...part('habits', Math.min(1, i.habitsDone / i.habitsDue)),
      detail: `${Math.min(i.habitsDone, i.habitsDue)} of ${i.habitsDue}`,
    })
  parts.push(
    part('mood', i.mood ? 1 : 0),
    part('sleep', i.sleep ? 1 : 0),
    part('water', i.water ? 1 : 0),
    part('journal', i.journal ? 1 : 0),
  )
  return parts
}

/** Share of the day complete, plus the whole parts finished ("3 of 5") and the first one left. */
export function dayProgress(i: DayProgressInput): {
  parts: DayPart[]
  done: number
  total: number
  ratio: number
  next: DayPart | null
} {
  const parts = dayParts(i)
  const total = parts.length
  const done = parts.filter((p) => p.complete).length
  const ratio = parts.reduce((sum, p) => sum + p.done, 0) / total
  return { parts, done, total, ratio, next: parts.find((p) => !p.complete) ?? null }
}

/**
 * "1 of 5 areas done. Next: Habits (2 of 5)" or "All 5 areas done". The count is whole areas, so it
 * says "areas" and names partial habit progress: otherwise "0 of 5 done" reads as wrong next to a
 * Habits card showing 2 of 5 ticked.
 */
export function progressLine(p: { done: number; total: number; next: DayPart | null }): string {
  if (!p.next) return `All ${p.total} areas done`
  const next =
    p.next.detail && p.next.done > 0 ? `${p.next.label} (${p.next.detail})` : p.next.label
  return `${p.done} of ${p.total} areas done. Next: ${next}`
}

const MOOD_WORD = ['Rough', 'Low', 'Okay', 'Good', 'Great'] as const

export function moodWord(mood: number): string {
  return MOOD_WORD[Math.min(5, Math.max(1, Math.round(mood))) - 1] ?? 'Okay'
}

export interface CheckinSummaryInput {
  mood: number | null
  sleepHours: number | null
  glasses: number | null
  waterGoal: number
}

/** One-line summary of a finished check-in: "Mood Good, Slept 7.7 h, Water 8/8". */
export function checkinSummary(i: CheckinSummaryInput): string {
  const parts: string[] = []
  if (i.mood !== null) parts.push(`Mood ${moodWord(i.mood)}`)
  if (i.sleepHours !== null) parts.push(`Slept ${i.sleepHours.toFixed(1)} h`)
  if (i.glasses !== null) parts.push(`Water ${i.glasses}/${i.waterGoal}`)
  return parts.join(', ')
}

const WIDGET_OF: Record<DayPartId, string> = {
  habits: 'habits',
  mood: 'health-mood',
  sleep: 'health-sleep',
  water: 'health-water',
  journal: 'journal-today',
}

export type Band = 'checkin' | 'do' | 'capture'

/** Which band a Today widget sits in. Unknown (future) widgets land in Capture. */
const BAND_OF: Record<string, Band> = {
  habits: 'do',
  'tasks-today': 'do',
  'bad-habits': 'do',
  'health-mood': 'checkin',
  'health-sleep': 'checkin',
  'health-water': 'checkin',
  'money-spend-today': 'capture',
  'journal-today': 'capture',
}

export const bandOf = (widgetId: string): Band => BAND_OF[widgetId] ?? 'capture'

export const BANDS: readonly { id: Band; title: string }[] = [
  { id: 'checkin', title: 'Check-in' },
  { id: 'do', title: 'Do' },
  { id: 'capture', title: 'Capture' },
]

const SWIPE_MIN = 60

/** Horizontal swipe from pointer deltas; null if too short or mostly vertical. */
export function swipeDirection(dx: number, dy: number): 'left' | 'right' | null {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return null
  return dx < 0 ? 'left' : 'right'
}

/** DOM id of the band a ring part lives in, so the checklist can scroll you to it. */
export const bandAnchor = (id: DayPartId): string => `band-${bandOf(WIDGET_OF[id])}`
