import { useEffect, useState } from 'react'
import { isNative } from '@/core/platform'
import { setSettings, useSettings } from '@/core/settings'
import { parseTime } from '@/core/reminders'
import type { Reminder } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { TextInput } from '@/ui/TextInput'
import { Toggle } from '@/ui/Toggle'

const DENIED =
  'Notifications are off for Daily Tracker. Turn them on in your phone settings (Apps, Daily Tracker, Notifications), then try again.'

/** Up to three daily reminders. They fire on this phone only and are not synced. */
export function RemindersSection() {
  const { reminders } = useSettings()
  const [denied, setDenied] = useState(false)
  // null while unknown; false shows the "Fire on the exact minute" button.
  const [exact, setExact] = useState<boolean | null>(null)
  const anyOn = reminders.some((r) => r.enabled)

  useEffect(() => {
    if (!isNative() || !anyOn) return
    let live = true
    const check = () =>
      void import('@/core/reminders.native')
        .then((m) => m.exactAlarmsAllowed())
        .then((ok) => live && setExact(ok))
    check()
    // Returning from the settings screen: refresh the status.
    const onVis = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [anyOn])

  if (!isNative()) {
    return (
      <Card>
        <CardHeader title="Reminders" />
        <p className="text-ink-muted">
          Daily reminders are available in the Android app. They run on your phone, so nothing here
          needs an account.
        </p>
      </Card>
    )
  }

  /** Save the new list, then make the phone's alarms match it. */
  async function commit(next: Reminder[]) {
    await setSettings({ reminders: next })
    const { syncReminders } = await import('@/core/reminders.native')
    await syncReminders(next)
  }

  const change = (id: Reminder['id'], patch: Partial<Reminder>) =>
    commit(reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  async function allowExact() {
    const { allowExactAlarms, syncReminders } = await import('@/core/reminders.native')
    const ok = await allowExactAlarms()
    setExact(ok)
    if (ok) await syncReminders(reminders)
  }

  async function toggle(r: Reminder, enabled: boolean) {
    setDenied(false)
    if (enabled) {
      const { requestReminderPermission } = await import('@/core/reminders.native')
      if (!(await requestReminderPermission())) {
        setDenied(true) // the toggle stays off: nothing was saved
        return
      }
    }
    await change(r.id, { enabled })
  }

  return (
    <Card>
      <CardHeader
        title="Reminders"
        subtitle="A gentle nudge each day. They stay on this phone and are not synced."
      />
      <div className="flex flex-col gap-4">
        {reminders.map((r) => (
          <div
            key={r.id}
            role="group"
            aria-label={r.label}
            className="flex flex-col gap-2 border-b border-line pb-4 last:border-b-0 last:pb-0"
          >
            {/* Name on its own line, then time and the switch. Side by side, the name and time boxes
                were wider than a phone's card (a text box will not shrink below ~20 characters). */}
            <TextInput
              key={r.label}
              aria-label={`Name of reminder ${r.id}`}
              defaultValue={r.label}
              maxLength={40}
              onBlur={(e) => {
                const label = e.target.value.trim()
                if (label && label !== r.label) void change(r.id, { label })
                else e.target.value = r.label
              }}
            />
            <div className="flex min-w-0 items-center gap-2">
              <div className="w-32 shrink-0">
                <TextInput
                  type="time"
                  aria-label={`${r.label} time`}
                  value={r.time}
                  className="px-2"
                  onChange={(e) => {
                    if (parseTime(e.target.value)) void change(r.id, { time: e.target.value })
                  }}
                />
              </div>
              <Toggle
                label="Remind me"
                pressed={r.enabled}
                className="min-w-0 flex-1"
                onPressedChange={(on) => void toggle(r, on)}
              />
            </div>
            <p className="text-sm text-ink-muted">{r.body}</p>
          </div>
        ))}
      </div>
      {anyOn && exact === false && (
        <div className="mt-4 flex flex-col gap-2 rounded-md bg-surface-2 p-3">
          <p className="text-sm text-ink-muted">
            Reminders may arrive a few minutes late. Allow exact alarms to get them on the minute.
          </p>
          <Button variant="secondary" onClick={() => void allowExact()}>
            Fire on the exact minute
          </Button>
        </div>
      )}
      {denied && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {DENIED}
        </p>
      )}
    </Card>
  )
}
