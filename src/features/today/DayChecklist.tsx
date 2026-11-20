import { useRef } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { cn } from '@/ui/cn'
import { spring } from '@/ui/motionTokens'
import { Sheet } from '@/ui/Sheet'
import { bandAnchor, type DayPart, type DayPartId } from './today.logic'

export interface DayChecklistProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  parts: readonly DayPart[]
  summary: string
}

/** "What counts" sheet behind the day ring: each part with its tick; tap one to jump to it. */
export function DayChecklist({ open, onOpenChange, parts, summary }: DayChecklistProps) {
  const reduce = useReducedMotion()
  /** The band a tapped item jumps to: the sheet hands focus there instead of back to the ring. */
  const target = useRef<HTMLElement | null>(null)
  const jump = (id: DayPartId) => {
    const band = document.getElementById(bandAnchor(id))
    if (band && !band.hasAttribute('tabindex')) band.setAttribute('tabindex', '-1')
    target.current = band
    onOpenChange(false)
    // Wait for the sheet to release focus and scroll lock before scrolling the page.
    window.setTimeout(() => {
      band?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    }, 120)
  }
  const focusOnClose = () => {
    const el = target.current
    target.current = null
    return el
  }
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Today's checklist"
      description={summary}
      focusOnClose={focusOnClose}
    >
      <ul className="flex flex-col gap-1">
        {parts.map((p, i) => (
          <motion.li
            key={p.id}
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...spring.snappy, delay: reduce ? 0 : 0.04 * i }}
          >
            <button
              type="button"
              onClick={() => jump(p.id)}
              className="flex min-h-12 w-full items-center gap-3 rounded-md px-2 text-left transition-colors hover:bg-surface-2"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full border',
                  p.complete
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-line text-transparent',
                )}
              >
                <Check className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn('block font-medium', p.complete && 'text-ink-muted')}>
                  {p.label}
                </span>
                <span className="block text-sm text-ink-muted">
                  {p.complete ? 'Done' : p.done > 0 ? `${Math.round(p.done * 100)}% done` : 'To do'}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
            </button>
          </motion.li>
        ))}
      </ul>
    </Sheet>
  )
}
