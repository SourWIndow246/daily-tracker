import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronDown } from 'lucide-react'
import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { cn } from './cn'
import { IconButton } from './IconButton'
import { CAN_ANIMATE, EASE_IN, spring } from './motionTokens'

export interface CardProps extends ComponentProps<'section'> {
  /** Adds a touch press-in; use when the whole card is a tap target. */
  interactive?: boolean
  /** Tighter padding for one-row Today cards. */
  compact?: boolean
  /** Lets the card fold down to its `summary` (e.g. a done Today card). */
  collapsible?: boolean
  /** Initial state when uncontrolled. Default true. */
  defaultOpen?: boolean
  /** Controlled open state. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Shown instead of the children while collapsed, e.g. a <SummaryRow>. */
  summary?: ReactNode
  /** Accessible names for the toggle. */
  expandLabel?: string
  collapseLabel?: string
}

/** Layered paper: hairline border, soft elevation, a gentle lift on hover. */
export function Card({
  className,
  interactive,
  compact,
  collapsible,
  defaultOpen = true,
  open,
  onOpenChange,
  summary,
  expandLabel = 'Expand',
  collapseLabel = 'Collapse',
  children,
  ...rest
}: CardProps) {
  const [inner, setInner] = useState(defaultOpen)
  const reduce = useReducedMotion()
  const bodyId = useId()
  const classes = cn(
    'card shadow-1 rounded-lg border border-line bg-surface',
    compact ? 'p-3' : 'p-4',
    interactive && 'card-press',
    className,
  )
  if (!collapsible) {
    return (
      <section className={classes} {...rest}>
        {children}
      </section>
    )
  }
  const isOpen = open ?? inner
  const toggle = () => {
    setInner(!isOpen)
    onOpenChange?.(!isOpen)
  }
  const t = reduce ? { duration: 0 } : spring.gentle
  const panel = isOpen ? (
    <motion.div
      key="open"
      id={bodyId}
      initial={CAN_ANIMATE ? { height: 0, opacity: 0 } : false}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0, transition: { duration: 0.16, ease: EASE_IN } }}
      transition={t}
      className="overflow-hidden"
    >
      {children}
      <div className="mt-2 flex justify-end">
        <IconButton
          icon={ChevronDown}
          label={collapseLabel}
          aria-expanded
          aria-controls={bodyId}
          onClick={toggle}
          className="rotate-180"
        />
      </div>
    </motion.div>
  ) : (
    <motion.div
      key="closed"
      id={bodyId}
      initial={CAN_ANIMATE ? { opacity: 0, y: reduce ? 0 : 6 } : false}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={t}
      className="flex items-center gap-2"
    >
      <div className="min-w-0 flex-1">{summary}</div>
      <IconButton
        icon={ChevronDown}
        label={expandLabel}
        aria-expanded={false}
        aria-controls={bodyId}
        onClick={toggle}
      />
    </motion.div>
  )
  return (
    <section className={classes} {...rest}>
      {CAN_ANIMATE ? (
        <AnimatePresence initial={false} mode="wait">
          {panel}
        </AnimatePresence>
      ) : (
        panel
      )}
    </section>
  )
}

export interface CardHeaderProps {
  title: string
  subtitle?: string
  /** Optional trailing control, e.g. a Button or IconButton. */
  action?: ReactNode
  /** Heading level to keep the document outline correct. Default 2. */
  level?: 2 | 3
  className?: string
}

export function CardHeader({ title, subtitle, action, level = 2, className }: CardHeaderProps) {
  const Heading = level === 2 ? 'h2' : 'h3'
  return (
    <div className={cn('mb-3 flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <Heading className="text-lg leading-snug">{title}</Heading>
        {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}
