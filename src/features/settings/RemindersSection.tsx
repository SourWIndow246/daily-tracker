import { useEffect, useId, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { isNative } from '@/core/platform'
import { getSettings, setSettings, useSettings } from '@/core/settings'
import {
  NOTIFICATIONS_DENIED,
  WATER_DEFAULT_EVERY,
  WATER_DEFAULT_UNTIL,
  WATER_ID,
  formatClock,
  intervalLabel,
  nextWaterTimes,
  parseTime,
  waterWindowValid,
} from '@/core/reminders'
import { HORIZON_DAYS, type ReminderKind } from '@/core/reminders.plan'
import type { Habit, Reminder } from '@/core/types'
import { useHabits } from '@/features/habits/habits.data'
import { CAN_ANIMATE, DURATION, EASE_IN, EASE_OUT } from '@/ui/motionTokens'
import { useReminderPlan } from './useReminderPlan'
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

const DENIED = NOTIFICATIONS_DENIED
const KIND_LABEL: Record<ReminderKind, string> = {
  med: 'Medicine',
  habit: 'Habit',
  checkin: 'Check-in',
  water: 'Water',
}
const UPCOMING_COUNT = 5

/** The habit's own reminder time, "HH:mm" (set in the habit form). */
const habitTime = (h: Habit): string | undefined =>
  (h as Habit & { reminderTime?: string }).reminderTime

/** Up to three reminders (water repeats through the day). They fire on this phone only and are not synced. */
export function RemindersSection() {
  const { reminders, medicineReminders, skipIfLogged } = useSettings()
  const habits = useHabits()
  const plan = useReminderPlan()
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
    await syncReminders()
  }

  /** Save a device switch (medicine reminders, skip if logged), then re-plan. */
  async function setSwitch(patch: { medicineReminders?: boolean; skipIfLogged?: boolean }) {
    setDenied(false)
    if (patch.medicineReminders) {
      const { requestReminderPermission } = await import('@/core/reminders.native')
      if (!(await requestReminderPermission())) {
        setDenied(true)
        return
      }
    }
    await setSettings(patch)
    const { syncReminders } = await import('@/core/reminders.native')
    await syncReminders()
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
    if (ok) await syncReminders()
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

  const withTime = (habits ?? [])
    .filter((h) => !h.archived && habitTime(h) !== undefined)
    .sort((a, b) => (habitTime(a) ?? '').localeCompare(habitTime(b) ?? ''))
  const upcoming = plan?.items.filter((i) => i.day === 0).slice(0, UPCOMING_COUNT) ?? []

  return (
    <>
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
        <div className="mt-4 flex flex-col gap-1 border-t border-line pt-4">
          <Toggle
            label="Medicine reminders"
            pressed={medicineReminders}
            onPressedChange={(on) => void setSwitch({ medicineReminders: on })}
          />
          <p className="px-1 text-sm text-ink-muted">
            A nudge at each dose time of your medicines.
          </p>
          <Toggle
            label="Skip reminders for things I've logged"
            pressed={skipIfLogged}
            className="mt-2"
            onPressedChange={(on) => void setSwitch({ skipIfLogged: on })}
          />
          <p className="px-1 text-sm text-ink-muted">
            No nudge for a habit, dose, mood, sleep or water you have already logged today.
          </p>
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

      <Card>
        <CardHeader
          title="Habit reminders"
          subtitle="Each habit can have its own time. Set it when you edit the habit."
        />
        {withTime.length === 0 ? (
          <p className="text-ink-muted">
            No habit has a reminder yet. Open a habit and turn on Remind me.
          </p>
        ) : (
          <ul className="flex flex-col">
            {withTime.map((h) => (
              <li key={h.id} className="border-b border-line last:border-b-0">
                <Link
                  to={`/habits/${h.id}`}
                  state={{ from: '/settings/reminders' }}
                  className="press flex min-h-12 items-center gap-3 rounded-md px-1 py-2 hover:bg-surface-2"
                >
                  <span className="min-w-0 flex-1 break-words text-base">{h.name}</span>
                  <span className="shrink-0 text-sm text-ink-muted tabular-nums">
                    {formatClock(habitTime(h) ?? '')}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="Upcoming today" subtitle="What this phone will remind you about next." />
        {plan && upcoming.length === 0 ? (
          <p className="text-ink-muted">Nothing more today.</p>
        ) : (
          <ul className="flex flex-col" aria-label="Upcoming reminders today">
            <AnimatePresence initial={false}>
              {upcoming.map((i) => (
                <motion.li
                  key={i.id}
                  layout="position"
                  initial={CAN_ANIMATE ? { opacity: 0, y: 6 } : false}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_OUT } }}
                  exit={
                    CAN_ANIMATE
                      ? { opacity: 0, transition: { duration: DURATION.instant, ease: EASE_IN } }
                      : undefined
                  }
                  className="flex min-h-12 items-start gap-3 border-b border-line py-2 last:border-b-0"
                >
                  <span className="w-16 shrink-0 pt-0.5 text-sm font-medium tabular-nums">
                    {formatClock(
                      `${String(i.at.getHours()).padStart(2, '0')}:${String(i.at.getMinutes()).padStart(2, '0')}`,
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-base">{i.title}</span>
                    <span className="block text-sm text-ink-muted">{KIND_LABEL[i.kind]}</span>
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        {plan && plan.fullDays < HORIZON_DAYS && (
          <p className="mt-3 text-sm text-ink-muted">
            Open Daily once a day to keep reminders fresh.
          </p>
        )}
      </Card>
    </>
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
