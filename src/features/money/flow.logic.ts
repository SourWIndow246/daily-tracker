import { monthRange } from '@/core/dates'
import { formatMoney } from '@/core/settings'
import type { DateKey, Expense, Income } from '@/core/types'

/** Money credited (+) and debited (-) over some period. Debits are the expenses; incomes are kept apart. */
export interface FlowTotals {
  credit: number
  debit: number
  /** credit - debit */
  net: number
}

export interface FlowEntry {
  id: string
  kind: 'credit' | 'debit'
  amount: number
  /** What the user wrote, or the source/category when there is no note. */
  label: string
  /** The source (credit) or category (debit) when the label is a note, else undefined. */
  detail: string | undefined
  createdAt: number
}

export interface FlowDay extends FlowTotals {
  date: DateKey
  /** Net of this day plus every earlier day in the ledger. */
  running: number
  /** Newest-created first. */
  entries: FlowEntry[]
}

export function flowTotals(
  expenses: readonly Pick<Expense, 'amount'>[],
  incomes: readonly Pick<Income, 'amount'>[],
): FlowTotals {
  const credit = incomes.reduce((s, i) => s + i.amount, 0)
  const debit = expenses.reduce((s, e) => s + e.amount, 0)
  return { credit, debit, net: credit - debit }
}

/** Totals for the calendar month containing `anchor`. Rows from other months are ignored. */
export function monthFlow(
  expenses: readonly Expense[],
  incomes: readonly Income[],
  anchor: DateKey,
): FlowTotals {
  const { from, to } = monthRange(anchor)
  const inMonth = <T extends { date: DateKey }>(r: T) => r.date >= from && r.date <= to
  return flowTotals(expenses.filter(inMonth), incomes.filter(inMonth))
}

/**
 * Day-by-day ledger, newest day first. Each day has its own credit, debit and net, and a running net
 * counted from the oldest day given (so pass one month for a month-to-date figure).
 */
export function flowLedger(
  expenses: readonly Expense[],
  incomes: readonly Income[],
): FlowDay[] {
  const days = new Map<DateKey, FlowEntry[]>()
  const push = (date: DateKey, entry: FlowEntry) => {
    const list = days.get(date) ?? []
    list.push(entry)
    days.set(date, list)
  }
  for (const i of incomes)
    push(i.date, {
      id: i.id,
      kind: 'credit',
      amount: i.amount,
      label: i.note || i.source,
      detail: i.note ? i.source : undefined,
      createdAt: i.createdAt,
    })
  for (const e of expenses)
    push(e.date, {
      id: e.id,
      kind: 'debit',
      amount: e.amount,
      label: e.note || e.category,
      detail: e.note ? e.category : undefined,
      createdAt: e.createdAt,
    })

  let running = 0
  const oldestFirst = [...days.keys()].sort().map((date): FlowDay => {
    const entries = (days.get(date) ?? []).sort((a, b) => b.createdAt - a.createdAt)
    const credit = entries.reduce((s, x) => (x.kind === 'credit' ? s + x.amount : s), 0)
    const debit = entries.reduce((s, x) => (x.kind === 'debit' ? s + x.amount : s), 0)
    running += credit - debit
    return { date, credit, debit, net: credit - debit, running, entries }
  })
  return oldestFirst.reverse()
}

/** "+₹1,200" for credits, "−₹300" (a real minus sign) for debits. */
export function signedMoney(minor: number, kind: 'credit' | 'debit'): string {
  return `${kind === 'credit' ? '+' : '−'}${formatMoney(minor)}`
}

/** A net figure with its sign as text: "+₹500", "−₹120", or plain "₹0". */
export function signedNet(net: number): string {
  if (net > 0) return signedMoney(net, 'credit')
  if (net < 0) return signedMoney(-net, 'debit')
  return formatMoney(0)
}

export const DEFAULT_SOURCES = [
  'Salary',
  'Freelance',
  'Refund',
  'Gift',
  'Interest',
  'Other',
] as const

/** Default sources first, then any custom ones already used. */
export function allSources(incomes: readonly Pick<Income, 'source'>[]): string[] {
  const out: string[] = [...DEFAULT_SOURCES]
  for (const { source } of incomes) if (!out.includes(source)) out.push(source)
  return out
}
