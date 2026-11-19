import { ChevronLeft, ChevronRight } from 'lucide-react'
import { motion } from 'motion/react'
import { useSelectedDate } from '@/app/selectedDate'
import { addDays, fromKey, todayKey } from '@/core/dates'
import { Button } from '@/ui/Button'
import { IconButton } from '@/ui/IconButton'
import { spring } from '@/ui/motionTokens'

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

/** "‹  Thu, 19 Nov  ›" with a Today pill when away from today. Never moves past today. */
export function DateSwitcher() {
  const { date, setDate, isToday } = useSelectedDate()
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Choose day">
      <div className="shadow-1 inline-flex items-center rounded-lg border border-line bg-surface p-0.5">
        <IconButton
          icon={ChevronLeft}
          label="Previous day"
          onClick={() => setDate(addDays(date, -1))}
        />
        <span
          aria-live="polite"
          className="tabular min-w-[7.5rem] px-2 text-center font-display text-base font-semibold"
        >
          {dateFmt.format(fromKey(date))}
        </span>
        <IconButton
          icon={ChevronRight}
          label="Next day"
          disabled={date >= todayKey()}
          onClick={() => setDate(addDays(date, 1))}
        />
      </div>
      {!isToday && (
        <motion.div
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={spring.snappy}
        >
          <Button variant="secondary" className="rounded-full!" onClick={() => setDate(todayKey())}>
            Today
          </Button>
        </motion.div>
      )}
    </div>
  )
}
