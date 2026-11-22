import { Check } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import type { DateKey } from '@/core/types'
import { Card } from '@/ui/Card'
import { SectionHeader } from '@/ui/SectionHeader'
import { CAN_ANIMATE, EASE_OUT } from '@/ui/motionTokens'
import { DoseRow } from './DoseRow'
import { allTaken, progressLine, type Dose } from './meds.logic'

interface Props {
  doses: readonly Dose[]
  date: DateKey
  today: DateKey
  onToggle: (dose: Dose) => void
}

/** "All taken today": a small pop (fade only under reduced motion), well under 300ms. */
function AllTaken({ date, today }: { date: DateKey; today: DateKey }) {
  const reduce = useReducedMotion()
  const move = CAN_ANIMATE && !reduce
  return (
    <motion.span
      key="all"
      initial={move ? { opacity: 0, scale: 0.92 } : false}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.24, ease: EASE_OUT }}
      className="inline-flex items-center gap-1 font-medium text-success"
    >
      <Check aria-hidden="true" className="size-4" strokeWidth={3} />
      {date === today ? 'All taken today' : 'All taken that day'}
    </motion.span>
  )
}

/** The Today card body for a list of doses. Presentational; the widget feeds it from the database. */
export function MedsTodayCard({ doses, date, today, onToggle }: Props) {
  const done = allTaken(doses)
  return (
    <Card compact>
      <SectionHeader
        title="Medicines"
        to="/meds"
        subtitle={
          <span aria-live="polite" className="tabular">
            {done ? <AllTaken date={date} today={today} /> : progressLine(doses, date, today)}
          </span>
        }
      />
      <ul className="mt-1 flex flex-col">
        {doses.map((d) => (
          <li key={d.key}>
            <DoseRow
              dose={d}
              past={date < today}
              disabled={date > today}
              onToggle={() => onToggle(d)}
            />
          </li>
        ))}
      </ul>
    </Card>
  )
}
