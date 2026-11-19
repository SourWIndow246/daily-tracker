import { Pencil, Trash2 } from 'lucide-react'
import { fromKey } from '@/core/dates'
import type { Task } from '@/core/types'
import { cn } from '@/ui/cn'
import { IconButton } from '@/ui/IconButton'
import type { TaskBucket } from './logic'

const dueFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const PRIORITY: Record<number, string | undefined> = { 1: 'Low priority', 3: 'High priority' }

export function TaskRow({
  task,
  bucket,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: Task
  bucket: TaskBucket
  onToggle: (t: Task) => void
  onEdit?: (t: Task) => void
  onDelete?: (t: Task) => void
}) {
  const done = task.doneAt !== null
  const meta = [
    bucket === 'overdue' && task.dueDate
      ? `Overdue since ${dueFmt.format(fromKey(task.dueDate))}`
      : null,
    bucket === 'upcoming' && task.dueDate ? `Due ${dueFmt.format(fromKey(task.dueDate))}` : null,
    PRIORITY[task.priority] ?? null,
  ].filter(Boolean)

  return (
    <li className="flex items-center gap-1 py-0.5 pl-1 pr-1">
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 px-2">
        <input
          type="checkbox"
          checked={done}
          onChange={() => onToggle(task)}
          className="size-5 shrink-0 accent-[var(--accent)]"
        />
        <span className="min-w-0">
          <span className={cn('block break-words', done && 'text-ink-muted line-through')}>
            {task.title}
          </span>
          {meta.length > 0 && (
            <span
              className={cn(
                'block text-sm',
                bucket === 'overdue' ? 'text-danger' : 'text-ink-muted',
              )}
            >
              {meta.join(' · ')}
            </span>
          )}
        </span>
      </label>
      {onEdit && (
        <IconButton icon={Pencil} label={`Edit ${task.title}`} onClick={() => onEdit(task)} />
      )}
      {onDelete && (
        <IconButton icon={Trash2} label={`Delete ${task.title}`} onClick={() => onDelete(task)} />
      )}
    </li>
  )
}
