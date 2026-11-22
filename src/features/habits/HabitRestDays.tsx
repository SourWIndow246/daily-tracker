import { motion, useReducedMotion } from 'motion/react'
import { cn } from '@/ui/cn'
import { CAN_ANIMATE, spring } from '@/ui/motionTokens'

const DAYS = [
  { day: 0, short: 'Sun', full: 'Sunday' },
  { day: 1, short: 'Mon', full: 'Monday' },
  { day: 2, short: 'Tue', full: 'Tuesday' },
  { day: 3, short: 'Wed', full: 'Wednesday' },
  { day: 4, short: 'Thu', full: 'Thursday' },
  { day: 5, short: 'Fri', full: 'Friday' },
  { day: 6, short: 'Sat', full: 'Saturday' },
] as const

/** Weekdays (0 = Sunday .. 6 = Saturday) in the order the week is shown. */
export function orderedWeekdays(weekStartsOn: 0 | 1): readonly (typeof DAYS)[number][] {
  return weekStartsOn === 1 ? [...DAYS.slice(1), DAYS[0]] : DAYS
}

export interface HabitRestDaysProps {
  /** Planned rest weekdays: 0 = Sunday .. 6 = Saturday. */
  value: readonly number[]
  onChange: (days: number[]) => void
  weekStartsOn?: 0 | 1
}

/**
 * "Rest days": one chip per weekday for planned days off a daily habit. A rest day is not due, so
 * it never breaks the streak. Each chip is a 48px toggle that reads out its full weekday name.
 */
export function HabitRestDays({ value, onChange, weekStartsOn = 1 }: HabitRestDaysProps) {
  const reduce = useReducedMotion()
  const toggle = (day: number) =>
    onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day].sort())
  const animated = CAN_ANIMATE && !reduce
  return (
    <div role="group" aria-labelledby="rest-days-label" className="flex flex-col gap-1.5">
      <span id="rest-days-label" className="text-sm font-medium">
        Rest days
      </span>
      <div className="flex flex-wrap gap-2">
        {orderedWeekdays(weekStartsOn).map(({ day, short, full }) => {
          const on = value.includes(day)
          return (
            <motion.button
              key={day}
              type="button"
              aria-pressed={on}
              aria-label={full}
              onClick={() => toggle(day)}
              whileTap={animated ? { scale: 0.94 } : undefined}
              transition={spring.snappy}
              className={cn(
                'flex min-h-12 min-w-12 items-center justify-center rounded-md border px-2 text-sm font-medium',
                'transition-colors duration-100 motion-reduce:transition-none',
                on
                  ? 'border-accent bg-accent/10 text-ink'
                  : 'border-line bg-surface text-ink-muted hover:bg-surface-2',
              )}
            >
              {short}
            </motion.button>
          )
        })}
      </div>
      <p className="text-sm text-ink-muted">
        Days off don&apos;t break your streak. Doing it anyway still counts.
      </p>
    </div>
  )
}
