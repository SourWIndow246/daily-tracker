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
  /** Areas whose card is hidden from Today; they do not count toward the day. */
  skip?: readonly DayPartId[]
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
  return parts.filter((p) => !i.skip?.includes(p.id))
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
  const ratio = total === 0 ? 0 : parts.reduce((sum, p) => sum + p.done, 0) / total
  return { parts, done, total, ratio, next: parts.find((p) => !p.complete) ?? null }
}

/**
 * "1 of 5 areas done. Next: Habits (2 of 5)" or "All 5 areas done". The count is whole areas, so it
 * says "areas" and names partial habit progress: otherwise "0 of 5 done" reads as wrong next to a
 * Habits card showing 2 of 5 ticked.
 */
export function progressLine(p: { done: number; total: number; next: DayPart | null }): string {
  if (p.total === 0) return 'Nothing on your list today'
  if (!p.next) return `All ${p.total} areas done`
  const next =
    p.next.detail && p.next.done > 0 ? `${p.next.label} (${p.next.detail})` : p.next.label
  return `${p.done} of ${p.total} areas done. Next: ${next}`
}

const WIDGET_OF: Record<DayPartId, string> = {
  habits: 'habits',
  mood: 'health-mood',
  sleep: 'health-sleep',
  water: 'health-water',
  journal: 'journal-today',
}

/** The Today card each ring part lives in. */
export const widgetOfPart = (id: DayPartId): string => WIDGET_OF[id]

/** Plain names for the Edit Today list. Unknown (future) cards get a tidied version of their id. */
const WIDGET_LABEL: Record<string, string> = {
  habits: 'Habits',
  'bad-habits': 'Bad habits',
  'tasks-today': 'Tasks',
  'health-mood': 'Mood and energy',
  'health-sleep': 'Sleep',
  'health-water': 'Water',
  'weight-today': 'Weight',
  'meds-today': 'Medicines',
  'cycle-today': 'Cycle',
  'money-spend-today': 'Spending',
  'journal-today': 'Journal',
  'recap-today': 'Monthly recap',
}

export function widgetLabel(id: string): string {
  const known = WIDGET_LABEL[id]
  if (known) return known
  const words = id
    .replace(/-today$/, '')
    .replace(/[-_]+/g, ' ')
    .trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : id
}

export interface TodayCardsPref {
  order: readonly string[]
  hidden: readonly string[]
}

/**
 * Cards in the order the person chose. Saved ids take the slots saved ids occupy in registry order,
 * in their saved sequence; ids the saved order has never seen (new features, a card that was gated
 * off when it was saved) keep their registry position.
 */
export function orderCards<T extends { id: string }>(
  items: readonly T[],
  order: readonly string[],
): T[] {
  const rank = (id: string) => order.indexOf(id)
  const queue = items.filter((w) => rank(w.id) !== -1).sort((a, b) => rank(a.id) - rank(b.id))
  return items.map((w) => (rank(w.id) === -1 ? w : (queue.shift() ?? w)))
}

/** Cards that show, in order: ordered, then minus the hidden ones. */
export function visibleCards<T extends { id: string }>(
  items: readonly T[],
  pref: TodayCardsPref,
): T[] {
  return orderCards(items, pref.order).filter((w) => !pref.hidden.includes(w.id))
}

/** Swap a card with its neighbour; returns the new full id order (unchanged at the ends). */
export function moveCard(ids: readonly string[], id: string, dir: -1 | 1): string[] {
  const at = ids.indexOf(id)
  const to = at + dir
  const out = [...ids]
  if (at === -1 || to < 0 || to >= out.length) return out
  out[at] = out[to] ?? id
  out[to] = id
  return out
}

const SWIPE_MIN = 60

/** Horizontal swipe from pointer deltas; null if too short or mostly vertical. */
export function swipeDirection(dx: number, dy: number): 'left' | 'right' | null {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return null
  return dx < 0 ? 'left' : 'right'
}

const FOLLOW_START = 10

/**
 * How far the day's content follows a finger that has moved (dx, dy): null until the drag is
 * clearly sideways. There is no day after today, so that way only gives a little.
 */
export function followSwipe(dx: number, dy: number, canGoForward: boolean): number | null {
  if (Math.abs(dx) < FOLLOW_START || Math.abs(dx) < Math.abs(dy) * 1.5) return null
  const past = dx - Math.sign(dx) * FOLLOW_START // no jump when it starts to follow
  return past * (dx < 0 && !canGoForward ? 0.15 : 0.7)
}

/** DOM id of a Today card, so the checklist and shortcuts can scroll to it. */
export const cardAnchor = (widgetId: string): string => `card-${widgetId}`

/** DOM id of the card a ring part lives in. */
export const partAnchor = (id: DayPartId): string => cardAnchor(WIDGET_OF[id])
