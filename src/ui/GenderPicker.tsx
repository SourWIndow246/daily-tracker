import * as RadioGroup from '@radix-ui/react-radio-group'
import { Check } from 'lucide-react'
import type { Gender } from '@/core/types'
import { cn } from './cn'

const GENDER_OPTIONS: readonly { value: Gender; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'nonbinary', label: 'Non-binary' },
  { value: 'unspecified', label: 'Prefer not to say' },
]

export interface GenderPickerProps {
  /** null = not answered: nothing is selected. */
  value: Gender | null
  onChange: (value: Gender) => void
  label?: string
  describedBy?: string
}

/** Four-way exclusive choice as a radiogroup: arrow keys move, 44px targets, check plus fill. */
export function GenderPicker({
  value,
  onChange,
  label = 'Gender',
  describedBy,
}: GenderPickerProps) {
  return (
    <RadioGroup.Root
      aria-label={label}
      aria-describedby={describedBy}
      value={value ?? ''}
      onValueChange={(v) => onChange(v as Gender)}
      className="grid grid-cols-2 gap-2"
    >
      {GENDER_OPTIONS.map((o) => {
        const on = value === o.value
        return (
          <RadioGroup.Item
            key={o.value}
            value={o.value}
            className={cn(
              'press flex min-h-11 items-center gap-2 rounded-lg border px-3 text-left text-sm transition-colors',
              on
                ? 'border-accent bg-accent/12 text-ink shadow-inset'
                : 'border-line bg-surface text-ink-muted shadow-1 hover:bg-surface-2',
            )}
          >
            <Check
              aria-hidden="true"
              className={cn('size-4 shrink-0 text-accent', on ? 'opacity-100' : 'opacity-0')}
            />
            {o.label}
          </RadioGroup.Item>
        )
      })}
    </RadioGroup.Root>
  )
}
