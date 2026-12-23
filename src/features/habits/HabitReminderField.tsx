import { useId } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CAN_ANIMATE, DURATION, EASE_IN, EASE_OUT } from '@/ui/motionTokens'
import { TextInput } from '@/ui/TextInput'
import { Toggle } from '@/ui/Toggle'

export const DEFAULT_HABIT_REMINDER = '09:00'

export interface HabitReminderFieldProps {
  /** "HH:mm", or undefined when this habit has no reminder. */
  value: string | undefined
  onChange: (value: string | undefined) => void
}

/** "Remind me" switch and, when on, the time of day the Android app reminds about this habit. */
export function HabitReminderField({ value, onChange }: HabitReminderFieldProps) {
  const timeId = useId()
  const hintId = useId()

  return (
    <div className="flex flex-col gap-1.5">
      <Toggle
        label="Remind me"
        pressed={value !== undefined}
        onPressedChange={(on) => onChange(on ? (value ?? DEFAULT_HABIT_REMINDER) : undefined)}
      />
      <AnimatePresence initial={false}>
        {value !== undefined && (
          <motion.div
            key="time"
            className="flex flex-col gap-1.5"
            initial={CAN_ANIMATE ? { opacity: 0, y: -4 } : false}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_OUT } }}
            exit={
              CAN_ANIMATE
                ? { opacity: 0, transition: { duration: DURATION.instant, ease: EASE_IN } }
                : undefined
            }
          >
            <label htmlFor={timeId} className="text-sm font-medium">
              Reminder time
            </label>
            <TextInput
              id={timeId}
              type="time"
              value={value}
              aria-describedby={hintId}
              className="min-h-12 w-40 px-3"
              onChange={(e) => {
                if (/^([01]\d|2[0-3]):[0-5]\d$/.test(e.target.value)) onChange(e.target.value)
              }}
            />
            <p id={hintId} className="text-sm text-ink-muted">
              On the days it is due. No nudge once you have logged it.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
