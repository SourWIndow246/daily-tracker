import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronDown } from 'lucide-react'
import { Card } from '@/ui/Card'
import { SummaryRow } from '@/ui/SummaryRow'
import { CAN_ANIMATE, EASE_OUT, spring } from '@/ui/motionTokens'
import { cn } from '@/ui/cn'

/** Wait this long after a band is completed before folding it, so a final tap isn't yanked away. */
const SETTLE_MS = 1400
/** Bands already complete when you open the app or change day fold straight away. */
const QUIET_MS = 1500

export interface BandSectionProps {
  id: string
  title: string
  /** Small muted line beside the title (a nudge while the band is empty). */
  note?: string
  /** Set when the band is finished; it then folds to this one-line summary. */
  summary?: string
  /** Changing day resets a manual expand and counts as a fresh open. */
  date: string
  className?: string
  children: ReactNode
}

/** A labelled Today band that folds to a one-line summary once complete. Tap it to edit again. */
export function BandSection({
  id,
  title,
  note,
  summary,
  date,
  className,
  children,
}: BandSectionProps) {
  const reduce = useReducedMotion()
  const complete = summary !== undefined
  const [armed, setArmed] = useState(false)
  const [forced, setForced] = useState<string | null>(null)
  const changedAt = useRef(0)

  useEffect(() => {
    changedAt.current = Date.now()
  }, [date])

  useEffect(() => {
    if (!complete) return
    const quiet = Date.now() - changedAt.current < QUIET_MS
    const t = window.setTimeout(() => setArmed(true), CAN_ANIMATE && !quiet ? SETTLE_MS : 0)
    return () => {
      window.clearTimeout(t)
      setArmed(false)
    }
  }, [complete, date])

  const folded = complete && armed && forced !== date
  const body = folded ? (
    <Card className="py-1">
      <SummaryRow
        label={title}
        value={summary}
        onClick={() => setForced(date)}
        action={
          <span className="flex shrink-0 items-center gap-1 text-sm text-ink-muted">
            Edit
            <ChevronDown aria-hidden="true" className="size-4" />
          </span>
        }
      />
    </Card>
  ) : (
    children
  )

  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn('min-w-0 scroll-mt-4', className)}
    >
      <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
        <h2 id={`${id}-title`} className="font-display text-base font-semibold text-ink">
          {title}
        </h2>
        {note && !folded && <span className="text-sm text-ink-muted">{note}</span>}
      </div>
      {CAN_ANIMATE ? (
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={folded ? 'folded' : 'open'}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } }}
            transition={spring.gentle}
          >
            {body}
          </motion.div>
        </AnimatePresence>
      ) : (
        body
      )}
    </section>
  )
}
