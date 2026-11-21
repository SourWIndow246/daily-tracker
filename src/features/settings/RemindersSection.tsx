import { useEffect, useId, useState } from 'react'
import { isNative } from '@/core/platform'
import { getSettings, setSettings, useSettings } from '@/core/settings'
import {
  WATER_DEFAULT_EVERY,
  WATER_DEFAULT_UNTIL,
  WATER_ID,
  formatClock,
  intervalLabel,
  nextWaterTimes,
  parseTime,
  waterWindowValid,
} from '@/core/reminders'
import type { Reminder } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { Segmented } from './Segmented'
import { TextInput } from '@/ui/TextInput'
import { Toggle } from '@/ui/Toggle'

const WINDOW_ERROR = 'Pick an end time that is after the start time.'
const EVERY_OPTIONS = [
  { value: '60', label: '1 h' },
  { value: '90', label: '1½ h' },
  { value: '120', label: '2 h' },
] as const

const DENIED =
  'Notifications are off for Daily Tracker. Turn them on in your phone settings (Apps, Daily Tracker, Notifications), then try again.'

/** Up to three reminders (water repeats through the day). They fire on this phone only and are not synced. */
export function RemindersSection() {
  const { reminders } = useSettings()
  const [denied, setDenied] = useState(false)
  const [windowError, setWindowError] = useState(false)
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

  // Reads the saved list, not the rendered one, so two quick edits never overwrite each other.
  const change = async (id: Reminder['id'], patch: Partial<Reminder>) => {
    const current = (await getSettings()).reminders
    await commit(current.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  async function allowExact() {
    const { allowExactAlarms, syncReminders } = await import('@/core/reminders.native')
    const ok = await allowExactAlarms()
    setExact(ok)
    if (ok) await syncReminders(reminders)
  }

  /** Save a new water window, or explain why not when the end is not after the start. */
  function changeWindow(r: Reminder, patch: Pick<Partial<Reminder>, 'time' | 'until'>) {
    const next = { time: r.time, until: r.until ?? WATER_DEFAULT_UNTIL, ...patch }
    if (!waterWindowValid(next) || next.time === next.until) {
      setWindowError(true)
      return
    }
    setWindowError(false)
    void change(r.id, patch)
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
            {r.id === WATER_ID ? (
              <WaterWindow
                r={r}
                error={windowError}
                onWindow={(patch) => changeWindow(r, patch)}
                onEvery={(everyMinutes) => void change(r.id, { everyMinutes })}
                onToggle={(on) => void toggle(r, on)}
              />
            ) : (
              <>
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
              </>
            )}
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

interface WaterWindowProps {
  r: Reminder
  error: boolean
  onWindow: (patch: Pick<Partial<Reminder>, 'time' | 'until'>) => void
  onEvery: (minutes: number) => void
  onToggle: (on: boolean) => void
}

/** The Water row: a repeat window (from, to, every 1 h / 1½ h / 2 h) and the next few times. */
function WaterWindow({ r, error, onWindow, onEvery, onToggle }: WaterWindowProps) {
  const fromId = useId()
  const toId = useId()
  const every = r.everyMinutes ?? WATER_DEFAULT_EVERY
  const until = r.until ?? WATER_DEFAULT_UNTIL
  const next = r.enabled ? nextWaterTimes(r, new Date()).map(formatClock) : []
  return (
    <>
      <p className="text-sm text-ink-muted">
        Every {intervalLabel(every)}, {formatClock(r.time)} – {formatClock(until)}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor={fromId} className="text-sm text-ink-muted">
            From
          </label>
          <TextInput
            id={fromId}
            type="time"
            aria-label={`${r.label} from`}
            value={r.time}
            className="px-2"
            onChange={(e) => {
              if (parseTime(e.target.value)) onWindow({ time: e.target.value })
            }}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor={toId} className="text-sm text-ink-muted">
            To
          </label>
          <TextInput
            id={toId}
            type="time"
            aria-label={`${r.label} until`}
            value={until}
            className="px-2"
            onChange={(e) => {
              if (parseTime(e.target.value)) onWindow({ until: e.target.value })
            }}
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {WINDOW_ERROR}
        </p>
      )}
      <Segmented
        label={`${r.label} interval`}
        value={String(every)}
        onChange={(v) => onEvery(Number(v))}
        options={EVERY_OPTIONS}
      />
      <Toggle label="Remind me" pressed={r.enabled} onPressedChange={onToggle} />
      <p className="text-sm text-ink-muted">
        {next.length > 0 ? `Next: ${next.join(', ')}` : r.body}
      </p>
    </>
  )
}
