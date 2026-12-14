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
