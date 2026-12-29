import { NavLink } from 'react-router'
import { cn } from '@/ui/cn'

const tab = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex min-h-11 flex-1 items-center justify-center rounded-md px-4 text-sm font-medium transition-colors',
    isActive ? 'bg-[var(--raised)] text-ink shadow-1' : 'text-ink-muted hover:text-ink',
  )

/** Daily / Weekly / Bad habits sub-navigation shared by the Habits pages. */
export function HabitsTabs() {
  return (
    <nav aria-label="Habit types" className="mb-4 flex gap-1 rounded-lg bg-[var(--tray)] p-1">
      <NavLink to="/habits" end className={tab}>
        Daily
      </NavLink>
      <NavLink to="/habits/weekly" className={tab}>
        Weekly
      </NavLink>
      <NavLink to="/habits/bad" className={tab}>
        Bad habits
      </NavLink>
    </nav>
  )
}
