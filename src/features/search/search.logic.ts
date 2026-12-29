import { formatMoney } from '@/core/settings'
import { toAmountInput } from '@/features/money/logic'
import type { Expense, Income, JournalEntry, MoodLog, Task, Workout } from '@/core/types'

export interface SearchData {
  tasks: readonly Task[]
  expenses: readonly Expense[]
  incomes: readonly Income[]
  journal: readonly JournalEntry[]
  workouts: readonly Workout[]
  moodLogs: readonly MoodLog[]
}
export type Hit =
  | { kind: 'task'; row: Task }
  | { kind: 'expense'; row: Expense }
  | { kind: 'income'; row: Income }
  | { kind: 'journal'; row: JournalEntry }
  | { kind: 'workout'; row: Workout }
  | { kind: 'mood'; row: MoodLog }

/** The most that is listed at once. */
export const MAX_HITS = 100

/** As it is typed and as it is shown: "₹1250.50 ₹1,250.50". */
const rupees = (paise: number) => `₹${toAmountInput(paise)} ${formatMoney(paise)}`

function textOf(h: Hit): string {
  switch (h.kind) {
    case 'task':
      return h.row.title
    case 'expense':
      return `${h.row.category} ${h.row.note ?? ''} ${rupees(h.row.amount)}`
    case 'income':
      return `${h.row.source} ${h.row.note ?? ''} ${rupees(h.row.amount)}`
    case 'journal':
      return h.row.body
    case 'workout':
      return `${h.row.type} ${h.row.note ?? ''}`
    case 'mood':
      return h.row.note ?? ''
  }
}

/** A task counts for the day it is due, or was made. */
export function dayOf(h: Hit): string {
  if (h.kind !== 'task') return h.row.date
  return h.row.dueDate ?? ''
}

/** Rows that contain every word typed, newest first; tasks without a date come last. */
export function search(data: SearchData, query: string): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const all: Hit[] = [
    ...data.tasks.map((row) => ({ kind: 'task' as const, row })),
    ...data.expenses.map((row) => ({ kind: 'expense' as const, row })),
    ...data.incomes.map((row) => ({ kind: 'income' as const, row })),
    ...data.journal.map((row) => ({ kind: 'journal' as const, row })),
    ...data.workouts.map((row) => ({ kind: 'workout' as const, row })),
    ...data.moodLogs.map((row) => ({ kind: 'mood' as const, row })),
  ]
  return all
    .filter((h) => {
      const text = textOf(h).toLowerCase()
      return words.every((w) => text.includes(w))
    })
    .sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || b.row.createdAt - a.row.createdAt)
}

/** The part of a long text around the first word found, so the match can be seen. */
export function snippet(text: string, query: string, around = 60): string {
  const first = query.toLowerCase().split(/\s+/).find(Boolean) ?? ''
  const plain = text.replace(/\s+/g, ' ').trim()
  const at = Math.max(0, plain.toLowerCase().indexOf(first))
  const from = at <= around ? 0 : plain.indexOf(' ', at - around) + 1
  const to = from + around * 3
  return `${from > 0 ? '… ' : ''}${plain.slice(from, to)}${to < plain.length ? ' …' : ''}`
}
