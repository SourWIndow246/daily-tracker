import { Minus, Plus } from 'lucide-react'
import { cn } from './cn'
import { IconButton } from './IconButton'

export interface NumberStepperProps {
  value: number
  onChange: (value: number) => void
  /** Accessible name for the whole control, e.g. "Glasses of water". */
  label: string
  min?: number
  max?: number
  step?: number
  /** Optional display formatter, e.g. (n) => `${n} min`. */
  format?: (value: number) => string
  className?: string
}

/** - / + stepper. The value is an aria-live output so changes are announced. */
export function NumberStepper({
  value,
  onChange,
  label,
  min = 0,
  max = Number.POSITIVE_INFINITY,
  step = 1,
  format,
  className,
}: NumberStepperProps) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, n)))
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('inline-flex items-center gap-2', className)}
    >
      <IconButton
        icon={Minus}
        label={`Decrease ${label}`}
        variant="secondary"
        disabled={value <= min}
        onClick={() => set(value - step)}
      />
      <output aria-live="polite" className="tabular min-w-12 text-center text-lg font-medium">
        {format ? format(value) : value}
      </output>
      <IconButton
        icon={Plus}
        label={`Increase ${label}`}
        variant="secondary"
        disabled={value >= max}
        onClick={() => set(value + step)}
      />
    </div>
  )
}
