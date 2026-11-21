import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { CAN_ANIMATE, spring } from '@/ui/motionTokens'
import { SummaryRow } from '@/ui/SummaryRow'
import { Collapse } from './Collapse'

interface Props {
  icon: LucideIcon
  label: string
  /** Logged result for the one-line view; `null` means nothing is logged yet. */
  summary: string | null
  notLoggedText?: string
  /** Button shown on the collapsed unlogged line, e.g. "Log last night". */
  logLabel: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Title shown above the open form. */
  heading: string
  hint?: string
  children: ReactNode
}

/**
 * Check-in card that is either a one-line summary or an open form. Unlogged shows
 * "Not logged yet", never a value that looks saved.
 */
export function CheckinCard({
  icon,
  label,
  summary,
  notLoggedText = 'Not logged yet',
  logLabel,
  open,
  onOpenChange,
  heading,
  hint,
  children,
}: Props) {
  const reduce = useReducedMotion()
  const layout = CAN_ANIMATE && !reduce
  return (
    <motion.div layout={layout ? 'position' : false} transition={spring.gentle}>
      <Card compact>
        <Collapse show={!open}>
          <SummaryRow
            icon={icon}
            label={label}
            value={summary ?? notLoggedText}
            action={
              summary === null ? (
                <Button variant="secondary" onClick={() => onOpenChange(true)}>
                  {logLabel}
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  aria-label={`Edit ${label.toLowerCase()}`}
                  onClick={() => onOpenChange(true)}
                >
                  Edit
                </Button>
              )
            }
          />
        </Collapse>
        <Collapse show={open}>
          <h2
            className={
              hint
                ? 'mb-1 text-base font-medium leading-snug'
                : 'mb-3 text-base font-medium leading-snug'
            }
          >
            {heading}
          </h2>
          {hint && <p className="mb-3 text-sm text-ink-muted">{hint}</p>}
          {children}
        </Collapse>
      </Card>
    </motion.div>
  )
}
