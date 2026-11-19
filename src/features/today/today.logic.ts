export function greetingFor(hour: number, name: string): string {
  const base = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const n = name.trim()
  return n ? `${base}, ${n}` : base
}

export interface DayProgressInput {
  habitsDue: number
  habitsDone: number
  mood: boolean
  sleep: boolean
  water: boolean
}

/**
 * Share of the day complete. Mood, sleep and water count one part each; habits add one more
 * part (fractional, by done ratio) only when some are due.
 */
export function dayProgress(i: DayProgressInput): { done: number; total: number; ratio: number } {
  let done = (i.mood ? 1 : 0) + (i.sleep ? 1 : 0) + (i.water ? 1 : 0)
  let total = 3
  if (i.habitsDue > 0) {
    total += 1
    done += Math.min(1, i.habitsDone / i.habitsDue)
  }
  return { done, total, ratio: done / total }
}

const SWIPE_MIN = 60

/** Horizontal swipe from pointer deltas; null if too short or mostly vertical. */
export function swipeDirection(dx: number, dy: number): 'left' | 'right' | null {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return null
  return dx < 0 ? 'left' : 'right'
}
