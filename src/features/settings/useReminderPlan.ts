import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { readPlanData } from '@/core/reminders.load'
import { planReminders, type ReminderPlan } from '@/core/reminders.plan'
import { useSettings } from '@/core/settings'

/** The plan the phone is holding right now (live): what Me, Reminders previews. Undefined while loading. */
export function useReminderPlan(): ReminderPlan | undefined {
  const settings = useSettings()
  const data = useLiveQuery(readPlanData, [])
  // Times that have passed drop off the list: look again every minute.
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60000))
  useEffect(() => {
    const t = setInterval(() => setMinute(Math.floor(Date.now() / 60000)), 30000)
    return () => clearInterval(t)
  }, [])
  return useMemo(
    () =>
      data &&
      planReminders({
        ...data,
        now: new Date(minute * 60000),
        reminders: settings.reminders,
        medicineReminders: settings.medicineReminders,
        skipIfLogged: settings.skipIfLogged,
        waterGoal: settings.waterGoal,
        weekStartsOn: settings.weekStartsOn,
      }),
    [data, minute, settings],
  )
}
