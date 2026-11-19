import { useId } from 'react'
import * as RadioGroup from '@radix-ui/react-radio-group'
import { motion } from 'motion/react'
import { cn } from '@/ui/cn'
import { spring } from '@/ui/motionTokens'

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
  const groupId = useId()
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
            'relative isolate flex min-h-11 flex-1 items-center justify-center rounded-md border px-3 text-sm font-medium',
            'transition-[color,background-color,border-color,box-shadow,translate] duration-150',
            value === o.value
              ? 'border-accent text-accent-ink'
              : 'border-line bg-surface text-ink shadow-1 hover:-translate-y-px hover:bg-surface-2 hover:shadow-2',
          )}
        >
          {value === o.value && (
            <motion.span
              layoutId={groupId}
              aria-hidden="true"
              className="absolute inset-0 -z-10 rounded-[inherit] bg-accent shadow-inset"
              transition={spring.snappy}
            />
          )}
          {o.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
