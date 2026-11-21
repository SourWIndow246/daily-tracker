import type { Habit } from '@/core/types'
import { catVar } from '@/ui/colors'
import { cn } from '@/ui/cn'
import { useLongPress } from '@/ui/useLongPress'
import { HabitCheck } from './HabitCheck'
import { HabitIcon } from './HabitIcon'
import { StreakBadge } from './StreakBadge'
import { streakUnit } from './habits.logic'

export interface HabitRowProps {
  habit: Habit
  done: boolean
  streak: number
  onToggle: () => void
  /** Long-press, right-click or the context-menu key: opens the quick-actions menu. */
  onMenu?: () => void
}

/**
 * One habit as a list row on Today: icon, name (always wraps in full), small streak, and a check
 * circle on the right. The whole row is the toggle, so the target is far larger than 44px.
 */
export function HabitRow({ habit, done, streak, onToggle, onMenu }: HabitRowProps) {
  const color = catVar(habit.color)
  const press = useLongPress(() => onMenu?.())
  return (
    <button
      type="button"
      aria-pressed={done}
      data-habit-id={habit.id}
      onClick={onToggle}
      {...(onMenu ? press : {})}
      className={cn(
        'press flex min-h-14 w-full select-none items-center gap-3 rounded-md px-2 py-2 text-left [-webkit-touch-callout:none]',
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
            done && 'text-ink-muted',
          )}
        >
          {habit.name}
        </span>
        <StreakBadge streak={streak} unit={streakUnit(habit)} />
      </span>
      <span className="flex size-11 shrink-0 items-center justify-center">
        <HabitCheck done={done} color={habit.color} />
      </span>
    </button>
  )
}
