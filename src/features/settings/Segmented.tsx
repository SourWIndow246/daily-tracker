import * as RadioGroup from '@radix-ui/react-radio-group'
import { cn } from '@/ui/cn'

export interface SegmentedProps<V extends string> {
  value: V
  onChange: (value: V) => void
  /** Accessible name of the group. */
  label: string
  options: readonly { value: V; label: string }[]
  className?: string
}

/** Small exclusive choice (2-3 options) as an accessible radiogroup: arrow keys move, Tab leaves. */
export function Segmented<V extends string>({
  value,
  onChange,
  label,
  options,
  className,
}: SegmentedProps<V>) {
  return (
    <RadioGroup.Root
      aria-label={label}
      value={value}
      onValueChange={(v) => onChange(v as V)}
      className={cn('flex gap-2', className)}
    >
      {options.map((o) => (
        <RadioGroup.Item
          key={o.value}
          value={o.value}
          className={cn(
            'flex min-h-11 flex-1 items-center justify-center rounded-md border px-3 text-sm font-medium transition-colors',
            value === o.value
              ? 'border-accent bg-accent text-accent-ink'
              : 'border-line bg-surface text-ink hover:bg-surface-2',
          )}
        >
          {o.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
