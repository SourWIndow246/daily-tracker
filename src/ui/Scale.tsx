import { useId, type ReactNode } from 'react'
import * as RadioGroup from '@radix-ui/react-radio-group'
import { motion } from 'motion/react'
import { cn } from './cn'
import { spring } from './motionTokens'

export type ScaleValue = 1 | 2 | 3 | 4 | 5

export interface ScaleProps {
  value: number | null | undefined
  onChange: (value: ScaleValue) => void
  /** Accessible name of the group, e.g. "Mood". */
  label: string
  /** Highest value: 5 (default) or 3. */
  max?: 3 | 5
  /** Spoken name per option, index 0 = value 1. */
  labels?: readonly string[]
  /** Custom option face (e.g. an SVG). Defaults to the number. */
  renderOption?: (value: ScaleValue, selected: boolean) => ReactNode
  /** No box round each option until it is chosen, for options that are pictures. */
  quiet?: boolean
  className?: string
}

const ALL: readonly ScaleValue[] = [1, 2, 3, 4, 5]

/**
 * 1-5 picker as an accessible radiogroup (arrow keys move, Tab leaves). With no value nothing is
 * filled, so an empty day reads as unlogged; the fill slides between options once chosen.
 */
export function Scale({
  value,
  onChange,
  label,
  max = 5,
  labels,
  renderOption,
  quiet,
  className,
}: ScaleProps) {
  const options = ALL.filter((n) => n <= max)
  const groupId = useId()
  return (
    <RadioGroup.Root
      aria-label={label}
      value={value ? String(value) : ''}
      onValueChange={(v) => onChange(Number(v) as ScaleValue)}
      className={cn('flex', quiet ? 'gap-1' : 'gap-2', className)}
    >
      {options.map((n) => {
        const selected = value === n
        const name = labels?.[n - 1]
        return (
          <RadioGroup.Item
            key={n}
            value={String(n)}
            aria-label={name ? `${n}, ${name}` : String(n)}
            data-selected={selected}
            className={cn(
              'press tabular relative isolate flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-md border text-base font-medium',
              'transition-[color,background-color,border-color,box-shadow,translate] duration-150',
              selected
                ? 'border-accent text-accent-ink'
                : quiet
                  ? 'border-transparent text-ink hover:bg-accent/10'
                  : 'border-line-strong bg-surface text-ink shadow-1 hover:-translate-y-px hover:bg-surface-2 hover:shadow-2',
            )}
          >
            {selected && (
              <motion.span
                layoutId={groupId}
                aria-hidden="true"
                className="absolute inset-0 -z-10 rounded-[inherit] bg-accent shadow-inset"
                transition={spring.snappy}
              />
            )}
            {renderOption ? renderOption(n, selected) : n}
          </RadioGroup.Item>
        )
      })}
    </RadioGroup.Root>
  )
}
