import { fromKey, rangeKeys } from '@/core/dates'
import type { Budget, DateKey, Expense, Income, RecurringExpense } from '@/core/types'
import { budgetStatus, totalsByCategory, type BudgetStatus } from '@/features/money/logic'
import { daysInMonth, monthOf, nextPostingDate } from '@/features/money/recurring.logic'
import { previousRange, type DateRange } from './insights.logic'

/** Rows only count when they are live and dated inside the range. */
function inRange<T extends { date: DateKey; deletedAt: number | null }>(
  rows: readonly T[],
  range: DateRange,
): T[] {
  return rows.filter((r) => r.deletedAt === null && r.date >= range.from && r.date <= range.to)
}

const sum = (rows: readonly { amount: number }[]): number => rows.reduce((s, r) => s + r.amount, 0)

// ---- Change against the previous period ----

export type ChangeDirection = 'up' | 'down' | 'same' | 'new' | 'none'

export interface Change {
  /** 'new' = nothing before, something now. 'none' = nothing in either period. */
  direction: ChangeDirection
  /** Whole percent, always >= 0; 0 for 'same', 'new' and 'none'. Never infinity. */
  percent: number
  /** Current minus previous, minor units. */
  delta: number
}

export function compareTotals(current: number, previous: number): Change {
  const delta = current - previous
  if (previous <= 0) {
    return current > 0
      ? { direction: 'new', percent: 0, delta }
      : { direction: 'none', percent: 0, delta }
  }
  if (delta === 0) return { direction: 'same', percent: 0, delta }
  const percent = Math.round((Math.abs(delta) / previous) * 100)
  if (percent === 0) return { direction: 'same', percent: 0, delta }
  return { direction: delta > 0 ? 'up' : 'down', percent, delta }
}

// ---- 1. Summary ----

export interface SpendSummary {
  total: number
  /** Length of the range in days. */
  days: number
  daysWithSpending: number
  /** Average across every day of the range, not only days with spending. Rounded to paise. */
  averagePerDay: number
  biggestDay: { date: DateKey; amount: number } | null
  previousTotal: number
  change: Change
}

export function summarizeSpending(expenses: readonly Expense[], range: DateRange): SpendSummary {
  const current = inRange(expenses, range)
  const prev = inRange(expenses, previousRange(range))
  const days = rangeKeys(range.from, range.to).length
  const perDay = new Map<DateKey, number>()
  for (const e of current) perDay.set(e.date, (perDay.get(e.date) ?? 0) + e.amount)
  let biggestDay: SpendSummary['biggestDay'] = null
  for (const [date, amount] of perDay) {
    if (
      !biggestDay ||
      amount > biggestDay.amount ||
      (amount === biggestDay.amount && date > biggestDay.date)
    ) {
      biggestDay = { date, amount }
    }
  }
  const total = sum(current)
  const previousTotal = sum(prev)
  return {
    total,
    days,
    daysWithSpending: perDay.size,
    averagePerDay: days > 0 ? Math.round(total / days) : 0,
    biggestDay,
    previousTotal,
    change: compareTotals(total, previousTotal),
  }
}

/** Total per day, only days with spending, oldest first. */
export function dailySpend(
  expenses: readonly Expense[],
  range: DateRange,
): { date: DateKey; value: number }[] {
  const totals = new Map<DateKey, number>()
  for (const e of inRange(expenses, range)) totals.set(e.date, (totals.get(e.date) ?? 0) + e.amount)
  return rangeKeys(range.from, range.to).flatMap((date) => {
    const value = totals.get(date)
    return value === undefined ? [] : [{ date, value }]
  })
}

// ---- 2. Spending vs income ----

export interface IncomeVsSpending {
  income: number
  spent: number
  /** Income minus spending: positive is saved, negative is overspent. */
  net: number
  /** Whole percent of income kept (negative when overspent); null when there is no income. */
  savingsRate: number | null
}

export function incomeVsSpending(
  incomes: readonly Income[],
  expenses: readonly Expense[],
  range: DateRange,
): IncomeVsSpending {
  const income = sum(inRange(incomes, range))
  const spent = sum(inRange(expenses, range))
  const net = income - spent
  return {
    income,
    spent,
    net,
    savingsRate: income > 0 ? Math.round((net / income) * 100) : null,
  }
}

// ---- 3. By category ----

export interface CategoryRow {
  category: string
  total: number
  /** Whole percent of this period's spending. */
  share: number
  previousTotal: number
  change: Change
}

export interface CategoryBreakdown {
  rows: CategoryRow[]
  /** Largest increase in rupees; null when nothing rose. */
  biggestRiser: CategoryRow | null
  /** Largest drop in rupees; null when nothing fell. */
  biggestFaller: CategoryRow | null
}

/**
 * Categories for this period, biggest first, then any that were spent on before but not now
 * (so a faller is never hidden). A tie for riser or faller goes to the alphabetically first name.
 */
export function categoryBreakdown(
  expenses: readonly Expense[],
  range: DateRange,
): CategoryBreakdown {
  const current = totalsByCategory(inRange(expenses, range))
  const previous = new Map(
    totalsByCategory(inRange(expenses, previousRange(range))).map((t) => [t.category, t.total]),
  )
  const all = current.reduce((s, t) => s + t.total, 0)
  const seen = new Set(current.map((t) => t.category))
  const entries = [
    ...current,
    ...[...previous.entries()]
      .filter(([category]) => !seen.has(category))
      .map(([category]) => ({ category, total: 0 }))
      .sort(
        (a, b) =>
          (previous.get(b.category) ?? 0) - (previous.get(a.category) ?? 0) ||
          a.category.localeCompare(b.category),
      ),
  ]
  const rows: CategoryRow[] = entries.map((t) => {
    const previousTotal = previous.get(t.category) ?? 0
    return {
      category: t.category,
      total: t.total,
      share: all > 0 ? Math.round((t.total / all) * 100) : 0,
      previousTotal,
      change: compareTotals(t.total, previousTotal),
    }
  })
  let biggestRiser: CategoryRow | null = null
  let biggestFaller: CategoryRow | null = null
  for (const r of rows) {
    // A change that rounds to 0% would read as "up 0%", so it is not a riser or faller.
    if (r.change.direction === 'same') continue
    const d = r.change.delta
    if (d > 0 && (!biggestRiser || d > biggestRiser.change.delta)) biggestRiser = r
    if (d < 0 && (!biggestFaller || d < biggestFaller.change.delta)) biggestFaller = r
  }
  return { rows, biggestRiser, biggestFaller }
}

// ---- 4. Budgets (current month) ----

export interface BudgetRow {
  id: string
  category: string
  limit: number
  spent: number
  status: BudgetStatus
  /**
   * Month-end spend if the daily pace of everyday spending holds, plus recurring payments already
   * made; null in the first days of the month.
   */
  projected: number | null
  /** Whether the projection ends above the limit. */
  projectedOver: boolean
}

export interface BudgetMonth {
  month: string
  dayOfMonth: number
  daysInMonth: number
  rows: BudgetRow[]
}

/** Too few days in a month make a pace meaningless. */
export const MIN_PROJECTION_DAYS = 3

export function budgetMonth(
  budgets: readonly Budget[],
  expenses: readonly Expense[],
  today: DateKey,
  recurrings: readonly RecurringExpense[] = [],
): BudgetMonth {
  const month = monthOf(today)
  const dim = daysInMonth(month)
  const dayOfMonth = Number(today.slice(8, 10))
  const spentBy = new Map<string, number>()
  // Recurring payments (rent, subscriptions) land once a month, so they are a fixed amount,
  // not part of the daily pace the projection extends to month end. Neither is one payment of
  // half the limit or more.
  const limitOf = new Map(budgets.map((b) => [b.category, b.monthlyLimit]))
  const fixedBy = new Map<string, number>()
  for (const e of expenses) {
    if (e.deletedAt !== null || monthOf(e.date) !== month || e.date > today) continue
    spentBy.set(e.category, (spentBy.get(e.category) ?? 0) + e.amount)
    if (e.recurringId || e.amount * 2 >= (limitOf.get(e.category) ?? Infinity))
      fixedBy.set(e.category, (fixedBy.get(e.category) ?? 0) + e.amount)
  }
  // Recurring payments still to come this month.
  const aheadBy = new Map<string, number>()
  for (const r of recurrings) {
    const next = nextPostingDate(r, today, expenses)
    if (next !== null && monthOf(next) === month)
      aheadBy.set(r.category, (aheadBy.get(r.category) ?? 0) + r.amount)
  }
  const rows = budgets
    .filter((b) => b.deletedAt === null && b.monthlyLimit > 0)
    .map((b): BudgetRow => {
      const spent = spentBy.get(b.category) ?? 0
      const fixed = fixedBy.get(b.category) ?? 0
      const projected =
        dayOfMonth < MIN_PROJECTION_DAYS
          ? null
          : fixed +
            (aheadBy.get(b.category) ?? 0) +
            Math.round(((spent - fixed) / dayOfMonth) * dim)
      return {
        id: b.id,
        category: b.category,
        limit: b.monthlyLimit,
        spent,
        status: budgetStatus(b, spent),
        projected,
        projectedOver: projected !== null && projected > b.monthlyLimit,
      }
    })
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit || a.category.localeCompare(b.category))
  return { month, dayOfMonth, daysInMonth: dim, rows }
}

// ---- 5. Recurring vs one-off ----

export interface RecurringItem {
  id: string
  category: string
  label: string
  /** Monthly cost, minor units. */
  monthly: number
}

export interface RecurringSplit {
  recurring: number
  oneOff: number
  /** Whole percent of spending that was recurring. */
  recurringShare: number
  items: RecurringItem[]
  monthlyTotal: number
}

/** Spending posted from a recurring payment (it carries a recurringId) against everything else. */
export function recurringSplit(
  expenses: readonly Expense[],
  recurrings: readonly RecurringExpense[],
  range: DateRange,
): RecurringSplit {
  const rows = inRange(expenses, range)
  const recurring = sum(rows.filter((e) => Boolean(e.recurringId)))
  const total = sum(rows)
  const items = recurrings
    .filter((r) => r.deletedAt === null && r.active)
    .map((r) => ({
      id: r.id,
      category: r.category,
      label: r.note?.trim() || r.category,
      monthly: r.amount,
    }))
    .sort((a, b) => b.monthly - a.monthly || a.label.localeCompare(b.label))
  return {
    recurring,
    oneOff: total - recurring,
    recurringShare: total > 0 ? Math.round((recurring / total) * 100) : 0,
    items,
    monthlyTotal: items.reduce((s, i) => s + i.monthly, 0),
  }
}

// ---- 6. Patterns ----

export interface WeekdaySpend {
  /** 0 = Sunday, as Date#getDay. */
  weekday: number
  total: number
  /** How many of this weekday fall in the range. */
  occurrences: number
  /** Total over occurrences, so a range with five Mondays and four Fridays stays fair. */
  average: number
}

export interface WeekdayPattern {
  /** In week order starting at `weekStartsOn`. */
  days: WeekdaySpend[]
  /** The weekday with the highest average; null when nothing was spent. */
  top: WeekdaySpend | null
}

function bump(a: number[], i: number, by: number): void {
  a[i] = (a[i] ?? 0) + by
}

export function weekdayPattern(
  expenses: readonly Expense[],
  range: DateRange,
  weekStartsOn: 0 | 1 = 1,
): WeekdayPattern {
  const totals = new Array<number>(7).fill(0)
  const counts = new Array<number>(7).fill(0)
  for (const k of rangeKeys(range.from, range.to)) bump(counts, fromKey(k).getDay(), 1)
  for (const e of inRange(expenses, range)) bump(totals, fromKey(e.date).getDay(), e.amount)
  const days = Array.from({ length: 7 }, (_, i) => {
    const weekday = (weekStartsOn + i) % 7
    const total = totals[weekday] ?? 0
    const occurrences = counts[weekday] ?? 0
    return {
      weekday,
      total,
      occurrences,
      average: occurrences > 0 ? Math.round(total / occurrences) : 0,
    }
  })
  let top: WeekdaySpend | null = null
  for (const d of days) if (d.total > 0 && (!top || d.average > top.average)) top = d
  return { days, top }
}

/** The biggest single expenses of the range, largest first (newest first on a tie). */
export function topExpenses(expenses: readonly Expense[], range: DateRange, count = 3): Expense[] {
  return inRange(expenses, range)
    .sort((a, b) => b.amount - a.amount || b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .slice(0, count)
}

// ---- Words ----

/** "30 days", or "year" for the Year range. */
export function periodName(days: number): string {
  return days === 365 ? 'year' : `${days} days`
}

/** "You spent ₹3,682, 18% more than the 30 days before." */
export function spendSentence(
  s: Pick<SpendSummary, 'total' | 'change' | 'days'>,
  money: (minor: number) => string,
): string {
  const before = `the ${periodName(s.days)} before`
  const { direction, percent } = s.change
  if (direction === 'none') return 'You have not logged any spending in this range.'
  const spent = `You spent ${money(s.total)}`
  if (direction === 'new') return `${spent}. You logged nothing in ${before}.`
  if (direction === 'same') return `${spent}, about the same as ${before}.`
  return `${spent}, ${percent}% ${direction === 'up' ? 'more' : 'less'} than ${before}.`
}
