import { motion } from 'motion/react'
import { cn } from './cn'
import { spring } from './motionTokens'

export interface ToggleProps {
  pressed: boolean
  onPressedChange: (pressed: boolean) => void
  label: string
  className?: string
}

/** On/off switch (role="switch", aria-checked). Knob position and "On/Off" text carry state, not just colour. */
export function Toggle({ pressed, onPressedChange, label, className }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={pressed}
      onClick={() => onPressedChange(!pressed)}
      className={cn(
        'press flex min-h-11 items-center justify-between gap-3 rounded-md px-1 text-left',
        className,
      )}
    >
      <span className="min-w-0 text-left text-sm font-medium">{label}</span>
      <span className="flex shrink-0 items-center gap-2 text-sm text-ink-muted">
        <span aria-hidden="true">{pressed ? 'On' : 'Off'}</span>
        <span
          aria-hidden="true"
          className={cn(
            'flex h-6 w-11 shrink-0 items-center rounded-full border border-line-strong p-0.5 shadow-inset transition-colors duration-200',
            pressed ? 'bg-accent' : 'bg-surface-2',
          )}
        >
          <motion.span
            className="size-5 rounded-full bg-surface shadow-2"
            initial={false}
            animate={{ x: pressed ? 20 : 0 }}
            transition={spring.snappy}
          />
        </span>
      </span>
    </button>
  )
}
