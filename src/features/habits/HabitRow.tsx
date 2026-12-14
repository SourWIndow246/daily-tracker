import type { Habit } from '@/core/types'
import { catVar } from '@/ui/colors'
import { Moon } from 'lucide-react'
import { cn } from '@/ui/cn'
import { useLongPress } from '@/ui/useLongPress'
import { CountProgressText } from './CountProgressText'
import { CountRing } from './CountRing'
import { HabitCheck } from './HabitCheck'
import { HabitIcon } from './HabitIcon'
import { StreakBadge } from './StreakBadge'
import { isCountHabit } from './habits.count'
import { streakUnit } from './habits.logic'

export interface HabitRowProps {
  habit: Habit
  done: boolean
  streak: number
  /** The day shown and whether it is today; only today's streak growing celebrates. */
  date?: string
  isToday?: boolean
  /** Resting today and not done: shows a quiet "Rest day" instead of the check. */
  rest?: 'rest-day' | 'skipped' | null
  /** Tap. For a count habit this adds one step instead of toggling. */
  onToggle: () => void
  /** Progress today for a count habit (the habit has a `target`); ignored otherwise. */
  count?: number
  /** Long-press, right-click or the context-menu key: opens the quick-actions menu. */
  onMenu?: () => void
}

/**
 * One habit as a list row on Today: icon, name (always wraps in full), small streak, and a check
 * circle on the right. The whole row is the toggle, so the target is far larger than 44px.
 */
export function HabitRow({
  habit,
  done,
  streak,
  date,
  isToday,
  rest = null,
  onToggle,
  count = 0,
  onMenu,
}: HabitRowProps) {
  const counting = isCountHabit(habit)
  const color = catVar(habit.color)
  const press = useLongPress(() => onMenu?.())
  return (
    <button
      type="button"
      aria-pressed={counting ? undefined : done}
      data-habit-id={habit.id}
      onClick={onToggle}
      {...(onMenu ? press : {})}
      className={cn(
        'press group flex min-h-14 w-full select-none items-center gap-3 rounded-md px-2 py-2 text-left [-webkit-touch-callout:none]',
        'transition-colors duration-150 hover:bg-surface-2 motion-reduce:transition-none',
      )}
    >
      <span
        aria-hidden="true"
        style={{ color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
        className="flex size-9 shrink-0 items-center justify-center rounded-full"
      >
        <HabitIcon name={habit.icon} className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <span
          id={`habit-name-${habit.id}`}
          className={cn(
            'w-full font-medium leading-snug break-words hyphens-auto',
            (done || rest) && 'text-ink-muted',
          )}
        >
          {habit.name}
        </span>
        {counting && <CountProgressText count={count} target={habit.target} unit={habit.unit} />}
        {counting && rest && !done && (
          <span className="inline-flex items-center gap-1 text-sm text-ink-muted">
            <Moon aria-hidden="true" className="size-4" />
            Rest day
            <span className="sr-only">. You can still count today.</span>
          </span>
        )}
        <StreakBadge
          streak={streak}
          unit={streakUnit(habit)}
          habitId={habit.id}
          date={date}
          isToday={isToday}
        />
      </span>
      {counting ? (
        <span
          className={cn(
            'flex size-12 shrink-0 items-center justify-center rounded-full',
            'transition-transform duration-100 group-active:scale-[0.94] motion-reduce:transition-none motion-reduce:group-active:scale-100',
          )}
        >
          <CountRing count={count} target={habit.target} unit={habit.unit} color={habit.color} />
        </span>
      ) : rest && !done ? (
        <span className="flex min-h-12 shrink-0 items-center gap-1 px-1 text-sm text-ink-muted">
          <Moon aria-hidden="true" className="size-4" />
          Rest day
          <span className="sr-only">. Tap to mark it done anyway.</span>
        </span>
      ) : (
        <span className="flex size-11 shrink-0 items-center justify-center">
          <HabitCheck done={done} color={habit.color} />
        </span>
      )}
    </button>
  )
}
