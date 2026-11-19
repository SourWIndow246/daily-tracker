import { Plus } from 'lucide-react'
import { Link } from 'react-router'

/** Stands in for the habits card until there is a habit: says what to do and what happens next. */
export function HabitTeachRow() {
  return (
    <Link
      to="/habits/new"
      className="press card shadow-1 flex min-h-16 items-center gap-3 rounded-lg border border-dashed border-line bg-surface p-4"
    >
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-full border border-dashed border-accent text-accent"
      >
        <Plus className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block font-medium">Add your first habit</span>
        <span className="block text-sm text-ink-muted">
          Then tap it here each day to check it off.
        </span>
      </span>
    </Link>
  )
}
