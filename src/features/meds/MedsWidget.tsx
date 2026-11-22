import { todayKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import type { DateKey } from '@/core/types'
import { useMinuteClock } from '@/features/today/useMinuteClock'
import { MedsTodayCard } from './MedsTodayCard'
import { useMedLogs, useMeds, useSetTaken } from './meds.data'
import { dosesFor } from './meds.logic'

/** Today card: each dose as a checkable row. Renders nothing until a medicine exists. */
export function MedsWidget({ date }: { date: DateKey }) {
  const meds = useMeds()
  const logs = useMedLogs()
  const setTaken = useSetTaken(logs)
  const { now } = useMinuteClock()
  if (!meds || !logs) return null
  const today = todayKey()
  const doses = dosesFor(meds, logs, date, today, now.getHours() * 60 + now.getMinutes())
  if (doses.length === 0) return null
  return (
    <MedsTodayCard
      doses={doses}
      date={date}
      today={today}
      onToggle={(d) => {
        if (d.taken) haptics.tap()
        else haptics.success()
        void setTaken(d.med.id, date, d.slot, !d.taken)
      }}
    />
  )
}
