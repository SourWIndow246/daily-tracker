import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useSelectedDate } from '@/app/selectedDate'
import { addDays, todayKey } from '@/core/dates'
import { Button } from '@/ui/Button'
import { IconButton } from '@/ui/IconButton'

/** Previous / next day with a Today reset. Never moves past today. */
export function DateSwitcher() {
  const { date, setDate, isToday } = useSelectedDate()
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Choose day">
      <IconButton
        icon={ChevronLeft}
        label="Previous day"
        onClick={() => setDate(addDays(date, -1))}
      />
      {!isToday && (
        <Button variant="secondary" onClick={() => setDate(todayKey())}>
          Today
        </Button>
      )}
      <IconButton
        icon={ChevronRight}
        label="Next day"
        disabled={date >= todayKey()}
        onClick={() => setDate(addDays(date, 1))}
      />
    </div>
  )
}
