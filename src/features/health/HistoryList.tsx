import type { ReactNode } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import type { DateKey } from '@/core/types'
import { IconButton } from '@/ui/IconButton'
import { dayLabel } from './range'

interface Props<T extends { id: string; date: DateKey }> {
  rows: readonly T[]
  summary: (row: T) => ReactNode
  onEdit: (row: T) => void
  onDelete: (row: T) => void
}

/** Newest first. */
export function HistoryList<T extends { id: string; date: DateKey }>({
  rows,
  summary,
  onEdit,
  onDelete,
}: Props<T>) {
  const sorted = [...rows].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <ul className="divide-y divide-line shadow-1 rounded-lg border border-line bg-surface">
      {sorted.map((row) => (
        <li key={row.id} className="flex items-center gap-2 py-1 pr-1 pl-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink-muted">{dayLabel(row.date)}</p>
            <p className="truncate">{summary(row)}</p>
          </div>
          <IconButton
            icon={Pencil}
            label={`Edit ${dayLabel(row.date)}`}
            onClick={() => onEdit(row)}
          />
          <IconButton
            icon={Trash2}
            variant="danger"
            label={`Delete ${dayLabel(row.date)}`}
            onClick={() => onDelete(row)}
          />
        </li>
      ))}
    </ul>
  )
}
