import { useSyncExternalStore } from 'react'
import { liveQuery } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { editedAt } from '@/core/editedAt'
import { buildRow, create, remove, restore, update } from '@/core/repo'
import { syncBus } from '@/core/syncBus'
import type { DateKey, Expense, RecurringExpense } from '@/core/types'
import { dedupeRecurringPosts, monthOf, planPostings, type PlannedPost } from './recurring.logic'

export interface RecurringInput {
  amount: number
  category: string
  note?: string
  dayOfMonth: number
}

export interface PostingResult {
  posted: Expense[]
  /** Duplicate posts (two devices) soft-deleted this run. */
  retired: number
}

// Freshly posted ids this session, for the one-time highlight fade on the list.
let fresh: ReadonlySet<string> = new Set()
const freshListeners = new Set<() => void>()
function addFresh(ids: readonly string[]): void {
  fresh = new Set([...fresh, ...ids])
  for (const fn of [...freshListeners]) fn()
}
/** Ids of expenses auto-posted since the app started. */
export function useFreshPostIds(): ReadonlySet<string> {
  return useSyncExternalStore(
    (fn) => {
      freshListeners.add(fn)
      return () => {
        freshListeners.delete(fn)
      }
    },
    () => fresh,
    () => fresh,
  )
}

/**
 * Post what is due and retire duplicate posts, in one transaction so a second tab or a sync pull
 * can never interleave between the check and the write. Safe to call as often as you like.
 */
export async function runRecurringPosting(today: DateKey = todayKey()): Promise<PostingResult> {
  const result = await db.transaction('rw', db.expenses, db.recurringExpenses, async () => {
    const recurrings = await db.recurringExpenses.filter((r) => r.deletedAt === null).toArray()
    // Every expense a recurring one made, soft-deleted included: a deleted post stays deleted.
    const linked = await db.expenses.where('recurringId').above('').toArray()

    const drop = dedupeRecurringPosts(linked)
    for (const row of linked) {
      if (!drop.includes(row.id)) continue
      await db.expenses.update(row.id, {
        deletedAt: Date.now(),
        updatedAt: editedAt(row),
        dirty: 1,
      })
    }

    const plan: PlannedPost[] = planPostings(recurrings, linked, today)
    const byId = new Map(recurrings.map((r) => [r.id, r]))
    const rows = plan.flatMap((p) => {
      const r = byId.get(p.recurringId)
      if (!r) return []
      return [
        buildRow('expenses', {
          date: p.date,
          amount: r.amount,
          category: r.category,
          ...(r.note ? { note: r.note } : {}),
          recurringId: r.id,
        }),
      ]
    })
    if (rows.length) await db.expenses.bulkAdd(rows)
    return { posted: rows, retired: drop.length }
  })
  if (result.posted.length || result.retired) syncBus.notify()
  if (result.posted.length) addFresh(result.posted.map((e) => e.id))
  return result
}

let running: Promise<unknown> = Promise.resolve()
/** Serialises runs inside this tab; the transaction covers other tabs. Errors never escape. */
function runQueued(): void {
  running = running
    .then(() => runRecurringPosting())
    .catch(() => {
      /* offline-first: a failed pass is simply retried on the next trigger */
    })
}

/**
 * Start the posting runner: once now, whenever recurring rows or their expenses change (that is
 * also how rows arriving from another device get deduped), when the app returns to the
 * foreground, and just after midnight. Returns a stop function.
 */
export function startRecurringPosting(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const scheduleMidnight = () => {
    const now = new Date()
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5)
    timer = setTimeout(() => {
      runQueued()
      scheduleMidnight()
    }, next.getTime() - now.getTime())
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') runQueued()
  }

  let debounce: ReturnType<typeof setTimeout> | undefined
  const sub = liveQuery(async () => {
    const [recs, linked] = await Promise.all([
      db.recurringExpenses.toArray(),
      db.expenses.where('recurringId').above('').toArray(),
    ])
    // A cheap signature: changes whenever a recurring or a linked expense is written.
    return `${recs.map((r) => `${r.id}:${r.updatedAt}`).join(',')}|${linked
      .map((e) => `${e.id}:${e.updatedAt}`)
      .join(',')}`
  }).subscribe({
    next: () => {
      clearTimeout(debounce)
      debounce = setTimeout(runQueued, 50)
    },
    error: () => {},
  })

  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('focus', onVisible)
  scheduleMidnight()
  return () => {
    sub.unsubscribe()
    clearTimeout(debounce)
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('focus', onVisible)
  }
}

export function addRecurring(input: RecurringInput, startDate: DateKey = todayKey()) {
  return create('recurringExpenses', {
    amount: input.amount,
    category: input.category,
    ...(input.note ? { note: input.note } : {}),
    dayOfMonth: input.dayOfMonth,
    startMonth: monthOf(startDate),
    active: true,
  })
}

/** Amount, category, note and day only: expenses already posted keep what they had. */
export function editRecurring(id: string, input: RecurringInput) {
  return update('recurringExpenses', id, {
    amount: input.amount,
    category: input.category,
    note: input.note ?? '',
    dayOfMonth: input.dayOfMonth,
  })
}

/** Pauses it, or starts it again from this month: the months it was paused stay empty. */
export function setRecurringActive(
  r: RecurringExpense,
  active: boolean,
  today: DateKey = todayKey(),
) {
  if (!active) return update('recurringExpenses', r.id, { active })
  const month = monthOf(today)
  return update('recurringExpenses', r.id, {
    active,
    startMonth: r.startMonth > month ? r.startMonth : month,
  })
}
export const deleteRecurring = (id: string) => remove('recurringExpenses', id)
export const undoDeleteRecurring = (id: string) => restore('recurringExpenses', id)

/**
 * "Repeat monthly" on a new expense: the recurring row and the expense are written together, the
 * expense already linked, so the runner never posts a second copy for that month.
 */
export async function createExpenseAndRecurring(
  expense: { date: DateKey; amount: number; category: string; note?: string },
  dayOfMonth: number,
): Promise<{ expense: Expense; recurring: RecurringExpense }> {
  const recurring = buildRow('recurringExpenses', {
    amount: expense.amount,
    category: expense.category,
    ...(expense.note ? { note: expense.note } : {}),
    dayOfMonth,
    startMonth: monthOf(expense.date),
    active: true,
  })
  const row = buildRow('expenses', {
    date: expense.date,
    amount: expense.amount,
    category: expense.category,
    ...(expense.note ? { note: expense.note } : {}),
    recurringId: recurring.id,
  })
  await db.transaction('rw', db.expenses, db.recurringExpenses, async () => {
    await db.recurringExpenses.add(recurring)
    await db.expenses.add(row)
  })
  syncBus.notify()
  return { expense: row, recurring }
}

/** Live recurring expenses plus every expense they posted (soft-deleted too), for the Recurring tab. */
export function useRecurring(): { items: RecurringExpense[]; posted: Expense[] } | undefined {
  return useLiveQuery(async () => {
    const [items, posted] = await Promise.all([
      db.recurringExpenses.filter((r) => r.deletedAt === null).toArray(),
      db.expenses.where('recurringId').above('').toArray(),
    ])
    items.sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.createdAt - b.createdAt)
    return { items, posted }
  }, [])
}
