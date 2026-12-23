import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { success } from '@/core/haptics'
import { update, upsertForDate, useRows, useRowsInRange } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { DateKey, MoodLog, SleepLog, WaterLog, Workout } from '@/core/types'
import { Button } from '@/ui/Button'
import { NumberStepper } from '@/ui/NumberStepper'
import { CAN_ANIMATE } from '@/ui/motionTokens'
import { Sheet } from '@/ui/Sheet'
import { MoodFields, type MoodDraft } from './MoodFields'
import { NapSection } from './NapSection'
import { SleepFields, type SleepDraft } from './SleepFields'
import { WorkoutFields } from './WorkoutFields'
import { toMoodInput, toSleepInput } from './inputs'
import { dayLabel } from './range'
import { validateWorkout, type WorkoutDraft, type WorkoutErrors } from './workoutForm'

interface ShellProps {
  title: string
  onClose: () => void
  onSubmit: () => Promise<boolean>
  /** Soft-deletes the entry (with an Undo toast) and closes the sheet. */
  onDelete?: () => void
  children: ReactNode
}

/** Just past the sheet's 200ms exit. */
const EXIT_MS = 220

/** Callers unmount these sheets on close, so let the sheet leave first. */
function useLeaving(unmount: () => void) {
  const [open, setOpen] = useState(true)
  const close = () => {
    setOpen(false)
    if (CAN_ANIMATE) setTimeout(unmount, EXIT_MS)
    else unmount()
  }
  return { open, close }
}

function EditShell({ title, onClose: unmount, onSubmit, onDelete, children }: ShellProps) {
  const [busy, setBusy] = useState(false)
  const { open, close: onClose } = useLeaving(unmount)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const ok = await onSubmit()
    setBusy(false)
    if (ok) {
      success()
      onClose()
    }
  }
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title={title}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {children}
        <Button type="submit" block disabled={busy}>
          Save changes
        </Button>
        {onDelete && (
          <Button
            variant="ghost"
            block
            className="text-danger"
            disabled={busy}
            onClick={() => {
              onDelete()
              onClose()
            }}
          >
            Delete entry
          </Button>
        )}
      </form>
    </Sheet>
  )
}

export function MoodEdit({
  row,
  onClose,
  onDelete,
}: {
  row: MoodLog
  onClose: () => void
  onDelete: (row: MoodLog) => void
}) {
  const logs = useRows('moodLogs')
  const knownTags = useMemo(() => [...new Set((logs ?? []).flatMap((l) => l.tags))], [logs])
  const [draft, setDraft] = useState<MoodDraft>({
    mood: row.mood,
    energy: row.energy,
    tags: row.tags,
    note: row.note ?? '',
  })
  return (
    <EditShell
      title={`Mood, ${dayLabel(row.date)}`}
      onClose={onClose}
      onDelete={() => onDelete(row)}
      onSubmit={async () => {
        if (draft.mood === null || draft.energy === null) return false
        await upsertForDate(
          'moodLogs',
          row.date,
          toMoodInput(row.date, { ...draft, mood: draft.mood, energy: draft.energy }),
        )
        return true
      }}
    >
      <MoodFields value={draft} onChange={setDraft} knownTags={knownTags} />
    </EditShell>
  )
}

export function SleepEdit({
  row,
  onClose,
  onDelete,
}: {
  row: SleepLog
  onClose: () => void
  onDelete: (row: SleepLog) => void
}) {
  const { sleepGoalHours } = useSettings()
  const naps = useRowsInRange('naps', row.date, row.date) ?? []
  const [draft, setDraft] = useState<SleepDraft>({
    bedTime: row.bedTime,
    wakeTime: row.wakeTime,
    quality: row.quality,
  })
  return (
    <EditShell
      title={`Sleep, ${dayLabel(row.date)}`}
      onClose={onClose}
      onDelete={() => onDelete(row)}
      onSubmit={async () => {
        if (!draft.bedTime || !draft.wakeTime || draft.quality === null) return false
        await upsertForDate(
          'sleepLogs',
          row.date,
          toSleepInput(row.date, { ...draft, quality: draft.quality }),
        )
        return true
      }}
    >
      <SleepFields
        value={draft}
        onChange={setDraft}
        goalHours={sleepGoalHours}
        napMinutes={naps.reduce((sum, n) => sum + n.minutes, 0)}
      />
      <NapSection date={row.date} naps={naps} />
    </EditShell>
  )
}

/** For a day with naps but no logged night: there is only the naps to change. */
export function NapsEdit({ date, onClose }: { date: DateKey; onClose: () => void }) {
  const naps = useRowsInRange('naps', date, date) ?? []
  const { open, close } = useLeaving(onClose)
  return (
    <Sheet open={open} onOpenChange={(o) => !o && close()} title={`Sleep, ${dayLabel(date)}`}>
      <NapSection date={date} naps={naps} />
    </Sheet>
  )
}

export function WaterEdit({
  row,
  onClose,
  onDelete,
}: {
  row: WaterLog
  onClose: () => void
  onDelete: (row: WaterLog) => void
}) {
  const [glasses, setGlasses] = useState(row.glasses)
  return (
    <EditShell
      title={`Water, ${dayLabel(row.date)}`}
      onClose={onClose}
      onDelete={() => onDelete(row)}
      onSubmit={async () => {
        await upsertForDate('waterLogs', row.date, { date: row.date, glasses })
        return true
      }}
    >
      <NumberStepper label="Glasses" value={glasses} onChange={setGlasses} />
    </EditShell>
  )
}

export function WorkoutEdit({
  row,
  onClose,
  onDelete,
}: {
  row: Workout
  onClose: () => void
  onDelete: (row: Workout) => void
}) {
  const [draft, setDraft] = useState<WorkoutDraft>({
    type: row.type,
    minutes: row.minutes,
    intensity: row.intensity,
    ...(row.note ? { note: row.note } : {}),
  })
  const [errors, setErrors] = useState<WorkoutErrors>({})
  return (
    <EditShell
      title={`Workout, ${dayLabel(row.date)}`}
      onClose={onClose}
      onDelete={() => onDelete(row)}
      onSubmit={async () => {
        const found = validateWorkout(draft)
        setErrors(found)
        if (Object.keys(found).length > 0) return false
        await update('workouts', row.id, {
          type: draft.type.trim(),
          minutes: draft.minutes,
          intensity: draft.intensity as Workout['intensity'],
          note: draft.note?.trim() || undefined,
        })
        return true
      }}
    >
      <WorkoutFields value={draft} onChange={setDraft} errors={errors} />
    </EditShell>
  )
}
