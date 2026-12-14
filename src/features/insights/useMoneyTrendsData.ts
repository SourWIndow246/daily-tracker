import { useMemo } from 'react'
import { monthRange } from '@/core/dates'
import { useRows, useRowsInRange } from '@/core/repo'
import type { Budget, DateKey, Expense, Income, RecurringExpense } from '@/core/types'
import { previousRange, type DateRange } from './insights.logic'

export interface MoneyTrendsData {
  /** Covers the previous period, the range and the current month (for budgets). */
  expenses: Expense[]
  /** Income in the range only. */
  incomes: Income[]
  budgets: Budget[]
  recurrings: RecurringExpense[]
}

/**
 * What the Money trends need, loaded only while that view is open (the other Trends tabs never
 * read these tables). `undefined` while anything is loading.
 */
export function useMoneyTrendsData(range: DateRange, today: DateKey): MoneyTrendsData | undefined {
  const from = useMemo(() => {
    const start = previousRange(range).from
    const monthStart = monthRange(today).from
    return monthStart < start ? monthStart : start
  }, [range, today])
  const to = range.to > today ? range.to : today
  const expenses = useRowsInRange('expenses', from, to)
  const incomes = useRowsInRange('incomes', range.from, range.to)
  const budgets = useRows('budgets')
  const recurrings = useRows('recurringExpenses')
  return useMemo(
    () =>
      expenses && incomes && budgets && recurrings
        ? { expenses, incomes, budgets, recurrings }
        : undefined,
    [expenses, incomes, budgets, recurrings],
  )
}
