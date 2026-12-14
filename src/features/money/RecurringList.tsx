import { Pause, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react'
import { fromKey } from '@/core/dates'
import { formatMoney } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { AnimatedList } from '@/ui/AnimatedList'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { cn } from '@/ui/cn'
import { ColorDot } from '@/ui/ColorDot'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { Stat } from '@/ui/Stat'
import { categoryColor } from './logic'
import {
  catchUpCappedBefore,
  monthlyRecurringTotal,
  nextPostingDate,
  scheduleLabel,
  type PostedLike,
  type RecurringLike,
} from './recurring.logic'

const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' })
const nextFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })

export interface RecurringListProps<T extends RecurringLike = RecurringLike> {
  items: readonly T[]
  /** Existing expenses (soft-deleted included) so "next" skips months already posted. */
  expenses?: readonly PostedLike[]
  today: DateKey
  onAdd: () => void
  onEdit: (r: T) => void
  onToggle: (r: T) => void
  onDelete: (r: T) => void
}

const nameOf = (r: RecurringLike): string => r.note || r.category

export function RecurringList<T extends RecurringLike>({
  items,
  expenses,
  today,
  onAdd,
  onEdit,
  onToggle,
  onDelete,
}: RecurringListProps<T>) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Repeat}
        title="Nothing recurring yet"
        description="Add rent or a subscription and it is logged for you every month."
        action={<Button onClick={onAdd}>Add recurring</Button>}
      />
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <Stat
          label="Subscriptions & recurring"
          value={<span>{formatMoney(monthlyRecurringTotal(items))} / month</span>}
          hint="Active ones only"
        />
      </Card>
      <AnimatedList
        className="shadow-1 overflow-hidden rounded-lg border border-line bg-surface"
        itemClassName="border-b border-line last:border-b-0"
        items={items}
        getKey={(r) => r.id}
        renderItem={(r) => {
          const next = nextPostingDate(r, today, expenses)
          const cappedBefore = catchUpCappedBefore(r, expenses ?? [], today)
          return (
            <div
              className={cn(
                'flex min-h-14 items-center gap-3 py-2 pr-1 pl-4',
                !r.active && 'opacity-70',
              )}
            >
              <ColorDot color={categoryColor(r.category)} size="md" />
              <div className="min-w-0 flex-1">
                <p className="break-words">
                  {nameOf(r)} · {formatMoney(r.amount)} · {scheduleLabel(r.dayOfMonth)}
                </p>
                <p className="text-sm text-ink-muted">
                  {r.active
                    ? next
                      ? `Next: ${nextFmt.format(fromKey(next))}`
                      : 'Up to date'
                    : 'Paused'}
                  {r.note ? ` · ${r.category}` : ''}
                </p>
                {cappedBefore && (
                  <p className="text-sm text-ink-muted">
                    Only the last 12 months were added; nothing before{' '}
                    {monthFmt.format(fromKey(`${cappedBefore}-01`))}.
                  </p>
                )}
              </div>
              <IconButton
                icon={r.active ? Pause : Play}
                label={`${r.active ? 'Pause' : 'Resume'} ${nameOf(r)}`}
                onClick={() => onToggle(r)}
              />
              <IconButton icon={Pencil} label={`Edit ${nameOf(r)}`} onClick={() => onEdit(r)} />
              <IconButton icon={Trash2} label={`Delete ${nameOf(r)}`} onClick={() => onDelete(r)} />
            </div>
          )
        }}
      />
      <Button variant="secondary" onClick={onAdd}>
        <Plus aria-hidden="true" className="size-4" />
        Add recurring
      </Button>
    </div>
  )
}
