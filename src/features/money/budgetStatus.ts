import { AlertTriangle, CheckCircle2, CircleAlert } from 'lucide-react'
import type { BudgetStatus } from './logic'

export const BUDGET_STATUS: Record<
  BudgetStatus,
  { text: string; Icon: typeof CheckCircle2; cls: string }
> = {
  ok: { text: 'On track', Icon: CheckCircle2, cls: 'text-ink-muted' },
  near: { text: 'Near limit', Icon: CircleAlert, cls: 'text-warning-ink' },
  over: { text: 'Over budget', Icon: AlertTriangle, cls: 'text-danger' },
}

/** Under the limit so far, but the month-end pace goes over it. */
export const HEADING_OVER: (typeof BUDGET_STATUS)[BudgetStatus] = {
  text: 'Heading over budget',
  Icon: CircleAlert,
  cls: 'text-warning-ink',
}
