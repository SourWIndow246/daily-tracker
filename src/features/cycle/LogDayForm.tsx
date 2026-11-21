import { useId, useState, type FormEvent } from 'react'
import { format } from 'date-fns'
import { Trash2 } from 'lucide-react'
import { fromKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import {
  CYCLE_SYMPTOMS,
  FLOW_LEVELS,
  type CycleSymptom,
  type DateKey,
  type FlowLevel,
  type PeriodLog,
} from '@/core/types'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { Field } from '@/ui/Field'
import { TextArea } from '@/ui/TextArea'
import { useToast } from '@/ui/Toast'
import { saveDay } from './cycle.data'
import { FLOW_LABEL, SYMPTOM_LABEL } from './cycle.labels'

const NOTE_MAX = 5000

interface Props {
  date: DateKey
  /** The day's saved entry, when there is one (edit mode). */
  existing: PeriodLog | undefined
  onDone: () => void
  onDelete?: (row: PeriodLog) => void
}

/** Flow, symptoms and a note for one day. Used by the sheet on the page, the Today card and quick-add. */
export function LogDayForm({ date, existing, onDone, onDelete }: Props) {
  const [flow, setFlow] = useState<FlowLevel | null>(existing?.flow ?? null)
  const [symptoms, setSymptoms] = useState<ReadonlySet<CycleSymptom>>(
    new Set(existing?.symptoms ?? []),
  )
  const [note, setNote] = useState(existing?.note ?? '')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const { toast } = useToast()
  const uid = useId()

  function toggle(s: CycleSymptom) {
    const next = new Set(symptoms)
    if (next.has(s)) next.delete(s)
    else next.add(s)
    setSymptoms(next)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (flow === null) {
      setError('Choose a flow first.')
      return
    }
    if (note.length > NOTE_MAX) {
      setError(`Notes can be up to ${NOTE_MAX} characters.`)
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      await saveDay(date, {
        flow,
        // Keep the list in its fixed order so the same choices always save the same way.
        symptoms: CYCLE_SYMPTOMS.filter((s) => symptoms.has(s)),
        note,
      })
    } catch {
      toast({ message: 'Could not save that. Try again.', tone: 'error' })
      setBusy(false)
      return
    }
    haptics.success()
    setBusy(false)
    onDone()
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
      <p className="text-sm text-ink-muted">{format(fromKey(date), 'EEEE d MMMM')}</p>

      <div
        role="group"
        aria-labelledby={`${uid}-flow`}
        aria-describedby={error ? `${uid}-err` : undefined}
        className="flex flex-col gap-1.5"
      >
        <p id={`${uid}-flow`} className="text-sm font-medium">
          Flow
        </p>
        <div className="flex flex-wrap gap-2">
          {FLOW_LEVELS.map((f) => (
            <Chip
              key={f}
              selected={flow === f}
              onClick={() => {
                setFlow(f)
                setError(undefined)
              }}
            >
              {FLOW_LABEL[f]}
            </Chip>
          ))}
        </div>
        {error && (
          <p id={`${uid}-err`} role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>

      <div role="group" aria-labelledby={`${uid}-sym`} className="flex flex-col gap-1.5">
        <p id={`${uid}-sym`} className="text-sm font-medium">
          Symptoms <span className="font-normal text-ink-muted">(optional)</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {CYCLE_SYMPTOMS.map((s) => (
            <Chip key={s} selected={symptoms.has(s)} onClick={() => toggle(s)}>
              {SYMPTOM_LABEL[s]}
            </Chip>
          ))}
        </div>
      </div>

      <Field label="Note (optional)">
        {(p) => (
          <TextArea
            {...p}
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" loading={busy}>
          {existing ? 'Save changes' : 'Save'}
        </Button>
        {existing && onDelete && (
          <Button
            variant="ghost"
            className="text-danger"
            onClick={() => {
              onDelete(existing)
              onDone()
            }}
          >
            <Trash2 aria-hidden="true" className="size-4" />
            Delete
          </Button>
        )}
      </div>
    </form>
  )
}
