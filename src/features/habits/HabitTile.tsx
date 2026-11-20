import { motion } from 'motion/react'
import type { Habit } from '@/core/types'
import { AnimatedCheck } from '@/ui/AnimatedCheck'
import { catBg, catVar } from '@/ui/colors'
import { cn } from '@/ui/cn'
import { CAN_ANIMATE, EASE_OUT } from '@/ui/motionTokens'
import { HabitIcon } from './HabitIcon'
import { StreakBadge } from './StreakBadge'
import { streakUnit } from './habits.logic'
import { useLongPress } from '@/ui/useLongPress'

export interface HabitTileProps {
  habit: Habit
  done: boolean
  streak: number
  onToggle: () => void
  /** Long-press, right-click or the context-menu key: opens the quick-actions menu. */
  onMenu?: () => void
}

/**
 * Square-ish Today tile for one habit. The aspect ratio is only a minimum: the name always
 * wraps in full (never truncated) and the tile grows to fit it. The whole tile is the toggle.
 */
export function HabitTile({ habit, done, streak, onToggle, onMenu }: HabitTileProps) {
  const color = catVar(habit.color)
  const press = useLongPress(() => onMenu?.())
  return (
    <button
      type="button"
      aria-pressed={done}
      data-habit-id={habit.id}
      onClick={onToggle}
      {...(onMenu ? press : {})}
      style={done ? { borderColor: color } : undefined}
      className={cn(
        'relative flex select-none aspect-square [-webkit-touch-callout:none] min-h-28 w-full flex-col items-start gap-2 rounded-lg border bg-surface p-3 text-left shadow-1',
        'press transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:transition-none',
        done ? 'bg-surface-2' : 'border-line hover:bg-surface-2',
      )}
    >
      <span className="flex w-full items-start justify-between gap-2">
        <span
          aria-hidden="true"
          style={{ color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
          className="flex size-10 shrink-0 items-center justify-center rounded-full"
        >
          <HabitIcon name={habit.icon} className="size-5" />
        </span>
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={CAN_ANIMATE && done ? { scale: [0.85, 1.12, 1] } : { scale: 1 }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-[background-color,border-color] duration-200 motion-reduce:transition-none',
            done
              ? cn(catBg[habit.color], 'border-transparent text-accent-ink')
              : 'border-ink-muted',
          )}
        >
          {done && <AnimatedCheck className="size-4" strokeWidth={3.5} />}
        </motion.span>
      </span>
      <span className="mt-auto flex w-full min-w-0 flex-col items-start gap-1">
        <span
          id={`habit-name-${habit.id}`}
          className={cn(
            'w-full text-sm leading-snug font-medium break-words hyphens-auto',
            done && 'text-ink-muted',
          )}
        >
          {habit.name}
        </span>
        <StreakBadge streak={streak} unit={streakUnit(habit)} />
      </span>
    </button>
  )
}
