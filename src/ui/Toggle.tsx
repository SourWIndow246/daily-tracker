import * as RadixToggle from '@radix-ui/react-toggle'
import { cn } from './cn'

export interface ToggleProps {
  pressed: boolean
  onPressedChange: (pressed: boolean) => void
  label: string
  className?: string
}

/** On/off control (aria-pressed). Knob position and "On/Off" text carry state, not just colour. */
export function Toggle({ pressed, onPressedChange, label, className }: ToggleProps) {
  return (
    <RadixToggle.Root
      pressed={pressed}
      onPressedChange={onPressedChange}
      className={cn(
        'flex min-h-11 items-center justify-between gap-3 rounded-md px-1 text-left',
        className,
      )}
    >
      <span className="text-sm font-medium">{label}</span>
      <span className="flex items-center gap-2 text-sm text-ink-muted">
        <span aria-hidden="true">{pressed ? 'On' : 'Off'}</span>
        <span
          aria-hidden="true"
          className={cn(
            'flex h-6 w-11 items-center rounded-full border border-line p-0.5 transition-colors',
            pressed ? 'bg-accent' : 'bg-surface-2',
          )}
        >
          <span
            className={cn(
              'size-5 rounded-full bg-surface transition-transform',
              pressed ? 'translate-x-5' : 'translate-x-0',
            )}
          />
        </span>
      </span>
    </RadixToggle.Root>
  )
}
