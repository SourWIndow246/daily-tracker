import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import type { DateKey } from '@/core/types'
import { AnimatedList } from '@/ui/AnimatedList'
import { Button } from '@/ui/Button'
import { dayLabel } from './range'

const PAGE = 7

interface Props<T extends { id: string; date: DateKey }> {
  rows: readonly T[]
  summary: (row: T) => ReactNode
  /** Tapping a row opens its edit sheet; delete lives there. */
  onEdit: (row: T) => void
}

/** Newest first, 7 at a time. Whole rows are the edit target; no per-row trash icons. */
export function HistoryList<T extends { id: string; date: DateKey }>({
  rows,
  summary,
  onEdit,
}: Props<T>) {
  const [shown, setShown] = useState(PAGE)
  const sorted = [...rows].sort((a, b) => b.date.localeCompare(a.date))
  const visible = sorted.slice(0, shown)
  const remaining = sorted.length - visible.length
  return (
    <div className="flex flex-col gap-2">
      <AnimatedList
        items={visible}
        getKey={(row) => row.id}
        className="m-0 list-none divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface p-0 shadow-1"
        renderItem={(row) => (
          <button
            type="button"
            aria-label={`Edit ${dayLabel(row.date)}`}
            onClick={() => onEdit(row)}
            className="press flex min-h-14 w-full items-center gap-2 px-4 py-2 text-left hover:bg-surface-2"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-ink-muted">{dayLabel(row.date)}</span>
              <span className="block break-words">{summary(row)}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
          </button>
        )}
      />
      {remaining > 0 && (
        <Button variant="ghost" className="self-center" onClick={() => setShown((n) => n + PAGE)}>
          Show more ({remaining})
        </Button>
      )}
    </div>
  )
}
