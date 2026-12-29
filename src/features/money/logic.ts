import { addDays, monthRange } from '@/core/dates'
import type { Budget, CategoryColor, DateKey, Expense } from '@/core/types'
import { CATEGORY_COLORS } from '@/ui/colors'

export const DEFAULT_CATEGORIES = [
  'Food',
  'Groceries',
  'Transport',
  'Bills',
  'Shopping',
  'Health',
  'Fun',
  'Other',
] as const

/** Largest single amount accepted: 10,000,000.00 rupees, in paise. */
export const MAX_AMOUNT = 1_000_000_000

/**
 * Rupee text to integer paise, or null when invalid. Parsed from the digits, never via floats.
 * Rejects negatives, junk, more than two decimals, zero (unless allowed) and anything over the max.
 */
export function parseAmount(raw: string, opts: { allowZero?: boolean } = {}): number | null {
  const text = raw.replace(/[,\s]/g, '')
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text)
  if (!m) return null
  const whole = Number(m[1])
  const paise = whole * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  if (!Number.isSafeInteger(paise) || paise > MAX_AMOUNT) return null
  if (paise === 0 && !opts.allowZero) return null
  return paise
}

/** Paise to an editable rupee string ("12", "12.50"). */
export function toAmountInput(minor: number): string {
  return minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2)
}

/** Sum of expenses dated in the same calendar month as `date`. */
export function monthTotal(expenses: readonly Expense[], date: DateKey): number {
  const { from, to } = monthRange(date)
  return expenses.reduce((sum, e) => (e.date >= from && e.date <= to ? sum + e.amount : sum), 0)
}

export function totalsByCategory(
  expenses: readonly Expense[],
): { category: string; total: number }[] {
  const map = new Map<string, number>()
  for (const e of expenses) map.set(e.category, (map.get(e.category) ?? 0) + e.amount)
  return [...map.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category))
}

export type BudgetStatus = 'ok' | 'near' | 'over'

export function budgetStatus(budget: Pick<Budget, 'monthlyLimit'>, spent: number): BudgetStatus {
  if (spent > budget.monthlyLimit) return 'over'
  if (spent > 0 && spent * 100 >= budget.monthlyLimit * 80) return 'near'
  return 'ok'
}

export function sumBudgets(budgets: readonly Pick<Budget, 'monthlyLimit'>[]): number {
  return budgets.reduce((sum, b) => sum + b.monthlyLimit, 0)
}

export interface DayGroup<T extends DatedAmount = Expense> {
  date: DateKey
  total: number
  items: T[]
}

interface DatedAmount {
  date: DateKey
  amount: number
  createdAt: number
}

/** Rows grouped by date (expenses or incomes), newest day first, each day newest-created first. */
export function groupByDay<T extends DatedAmount>(expenses: readonly T[]): DayGroup<T>[] {
  const map = new Map<DateKey, DayGroup<T>>()
  for (const e of expenses) {
    const g = map.get(e.date) ?? { date: e.date, total: 0, items: [] }
    g.total += e.amount
    g.items.push(e)
    map.set(e.date, g)
  }
  return [...map.values()]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((g) => ({ ...g, items: g.items.sort((a, b) => b.createdAt - a.createdAt) }))
}

/** Default categories first, then any custom ones already used by expenses or budgets. */
export function allCategories(
  expenses: readonly Pick<Expense, 'category'>[],
  budgets: readonly Pick<Budget, 'category'>[],
): string[] {
  const out: string[] = [...DEFAULT_CATEGORIES]
  for (const { category } of [...expenses, ...budgets])
    if (!out.includes(category)) out.push(category)
  return out
}

/** A stable colour per category: defaults get distinct ones, custom names hash into the palette. */
export function categoryColor(category: string): CategoryColor {
  const key = category.trim().toLowerCase()
  const idx = DEFAULT_CATEGORIES.findIndex((c) => c.toLowerCase() === key)
  let i = idx
  if (i < 0) {
    let h = 0
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    i = h
  }
  return CATEGORY_COLORS[i % CATEGORY_COLORS.length] ?? 'teal'
}

/** What is left of a limit for each day still to come this month, today included; whole rupees. */
export function leftPerDay(limit: number, spent: number, today: DateKey): number {
  const days = Number(monthRange(today).to.slice(8)) - Number(today.slice(8)) + 1
  return Math.max(0, Math.floor((limit - spent) / days / 100) * 100)
}

export interface UsualExpense {
  amount: number
  category: string
  note: string
}

/** What is spent again and again: the same note (or category) and amount twice or more in 60 days. */
export function usualExpenses(
  expenses: readonly Expense[],
  today: DateKey,
  max = 4,
): UsualExpense[] {
  const since = addDays(today, -60)
  const seen = new Map<string, UsualExpense & { times: number; last: number }>()
  for (const e of expenses) {
    if (e.date < since || e.date > today || e.recurringId) continue
    const note = e.note?.trim() ?? ''
    const key = `${e.category}|${note.toLowerCase()}|${e.amount}`
    const had = seen.get(key)
    if (!had)
      seen.set(key, {
        ...{ amount: e.amount, category: e.category, note },
        times: 1,
        last: e.createdAt,
      })
    else seen.set(key, { ...had, times: had.times + 1, last: Math.max(had.last, e.createdAt) })
  }
  return [...seen.values()]
    .filter((u) => u.times > 1)
    .sort((a, b) => b.times - a.times || b.last - a.last)
    .slice(0, max)
    .map(({ amount, category, note }) => ({ amount, category, note }))
}
