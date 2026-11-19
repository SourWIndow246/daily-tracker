import type { DateKey, JournalEntry } from '@/core/types'

export const PROMPTS: readonly string[] = [
  'What went well today?',
  'What drained you today?',
  'What are you grateful for right now?',
  'What did you learn today?',
  'What is one thing you would do differently?',
  'Who made your day better, and how?',
  'What are you looking forward to?',
  'What was the hardest moment today, and how did you handle it?',
  'What small win deserves a mention?',
  'How are you feeling, honestly?',
  'What did you do today just for yourself?',
  'What is on your mind that you have not said out loud?',
  'What gave you energy today?',
  'What is one thing you are avoiding?',
  'What would make tomorrow a good day?',
  'What did you notice today that you usually miss?',
  'What are you proud of this week?',
  'What is a worry you can put down for tonight?',
  'Describe a moment you want to remember.',
  'What did you spend your time on, and was it worth it?',
  'What is one kind thing you did or received?',
  'What are you curious about lately?',
  'What boundary did you keep, or wish you had?',
  'What made you laugh?',
  'What do you need more of right now?',
  'What do you need less of right now?',
  'What is one thing you are learning to accept?',
  'Which habit helped you most today?',
  'What would you tell a friend who had your day?',
  'What is one thing you will let go of?',
]

/** Same prompt all day for a given date; steps through the list as dates advance. */
export function dailyPrompt(date: DateKey): string {
  let h = 0
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return PROMPTS[h % PROMPTS.length] ?? PROMPTS[0] ?? ''
}

export interface TextPart {
  text: string
  match: boolean
}

/** Splits text around case-insensitive matches of `query`. Plain strings only, no markup. */
export function splitHighlight(text: string, query: string): TextPart[] {
  const q = query.trim().toLowerCase()
  if (!q) return [{ text, match: false }]
  const lower = text.toLowerCase()
  const parts: TextPart[] = []
  let i = 0
  while (i < text.length) {
    const at = lower.indexOf(q, i)
    if (at === -1) break
    if (at > i) parts.push({ text: text.slice(i, at), match: false })
    parts.push({ text: text.slice(at, at + q.length), match: true })
    i = at + q.length
  }
  if (i < text.length) parts.push({ text: text.slice(i), match: false })
  return parts.length > 0 ? parts : [{ text, match: false }]
}

/** Entries containing `query` (case-insensitive), newest first. A blank query keeps all. */
export function filterEntries(entries: readonly JournalEntry[], query: string): JournalEntry[] {
  const q = query.trim().toLowerCase()
  return entries
    .filter((e) => !q || e.body.toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** First two non-empty lines with heading/list markers removed. */
export function firstLines(body: string): string {
  return body
    .split('\n')
    .map((l) => l.replace(/^\s*(#{1,6}\s+|[-*+]\s+|>\s+)/, '').trim())
    .filter(Boolean)
    .slice(0, 2)
    .join('\n')
}

const SNIPPET_LEN = 160

/** A short plain-text excerpt: the start of the entry, or the area around the first match. */
export function snippet(body: string, query: string): string {
  const q = query.trim().toLowerCase()
  const at = q ? body.toLowerCase().indexOf(q) : -1
  if (at <= 60) return body.length > SNIPPET_LEN ? `${body.slice(0, SNIPPET_LEN)}…` : body
  const start = at - 60
  const end = start + SNIPPET_LEN
  return `…${body.slice(start, end)}${end < body.length ? '…' : ''}`
}
