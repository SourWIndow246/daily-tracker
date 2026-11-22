import { cn } from '@/ui/cn'
import { useLongPress } from '@/ui/useLongPress'
import type { CategoryColor } from '@/core/types'
import { CountRing } from './CountRing'
import { progressLabel, stepFor } from './habits.count'

/**
 * The tap target for a count habit on the Habits pages: a 48px+ button around the ring. Tap adds
 * one step; long-press, right-click or the context-menu key opens the amount sheet.
 */
export function CountRingButton({
  name,
  count,
  target,
  unit,
  color,
  onAdd,
  onMenu,
  className,
}: {
  name: string
  count: number
  target: number
  unit?: string | undefined
  color: CategoryColor
  onAdd: () => void
  onMenu: () => void
  className?: string
}) {
  const press = useLongPress(onMenu)
  const step = stepFor(target)
  return (
    <button
      type="button"
      aria-label={`${name}, ${progressLabel(count, target, unit)}. Add ${step}${unit ? ` ${unit}` : ''}`}
      onClick={onAdd}
      {...press}
      className={cn(
        'group flex min-h-14 min-w-12 shrink-0 select-none items-center justify-center pl-3 pr-2 [-webkit-touch-callout:none]',
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full transition-transform duration-100 group-active:scale-[0.94] motion-reduce:transition-none motion-reduce:group-active:scale-100">
        <CountRing count={count} target={target} unit={unit} color={color} />
      </span>
    </button>
  )
}
