import { useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { IconButton } from '@/ui/IconButton'
import { TextArea } from '@/ui/TextArea'
import { TextInput } from '@/ui/TextInput'
import { cn } from '@/ui/cn'
import {
  DOSE_MAX,
  MAX_TIMES,
  NAME_MAX,
  SUGGESTIONS,
  isTime,
  nextTimeIdea,
  normalizeTimes,
  type MedInput,
} from './meds.logic'

interface Props {
  initial?: MedInput
  submitLabel: string
  /** Show tap-to-fill example names (for the very first medicine). */
  suggestions?: boolean
  onSubmit: (input: MedInput) => Promise<void> | void
  onCancel?: () => void
}

/** Name, dose, the times of day (one per dose) and an optional note. */
export function MedForm({ initial, submitLabel, suggestions, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [dose, setDose] = useState(initial?.dose ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [times, setTimes] = useState<string[]>(initial?.times.length ? initial.times : ['09:00'])
  const [error, setError] = useState<string>()
  const [timeError, setTimeError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Give it a name.')
      return
    }
    if (times.some((t) => !isTime(t))) {
      setTimeError('Pick a time for every dose.')
      return
    }
    const clean = normalizeTimes(times)
    if (clean.length === 0) {
      setTimeError('Add at least one time.')
      return
    }
    setBusy(true)
    try {
      await onSubmit({ name, dose, times: clean, note })
      if (!initial) {
        setName('')
        setDose('')
        setNote('')
        setTimes(['09:00'])
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4 text-left" noValidate>
      <Field label="Medicine or supplement" error={error}>
        {(p) => (
          <TextInput
            {...p}
            value={name}
            maxLength={NAME_MAX}
            autoComplete="off"
            placeholder="e.g. Vitamin D"
            onChange={(e) => {
              setName(e.target.value)
              setError(undefined)
            }}
          />
        )}
      </Field>
      {suggestions && (
        <div role="group" aria-label="Ideas" className="-mt-1 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setName(s)
                setError(undefined)
              }}
              className={cn(
                'min-h-11 rounded-full border px-4 text-sm font-medium transition-colors',
                name === s
                  ? 'border-accent bg-accent/10 text-ink'
                  : 'border-line bg-surface text-ink-muted hover:bg-surface-2 hover:text-ink',
              )}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <Field label="Dose (optional)">
        {(p) => (
          <TextInput
            {...p}
            value={dose}
            maxLength={DOSE_MAX}
            autoComplete="off"
            placeholder="e.g. 500 mg"
            onChange={(e) => setDose(e.target.value)}
          />
        )}
      </Field>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">Times each day</legend>
        {times.map((t, i) => (
          <div key={i} className="flex items-center gap-2">
            <TextInput
              type="time"
              aria-label={`Dose ${i + 1} time`}
              value={t}
              aria-invalid={timeError && !isTime(t) ? true : undefined}
              onChange={(e) => {
                setTimes((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))
                setTimeError(undefined)
              }}
              className="min-h-12 flex-1"
            />
            {times.length > 1 && (
              <IconButton
                icon={X}
                label={`Remove dose ${i + 1}`}
                onClick={() => setTimes((cur) => cur.filter((_, j) => j !== i))}
              />
            )}
          </div>
        ))}
        {timeError && (
          <p role="alert" className="text-sm text-danger">
            {timeError}
          </p>
        )}
        {times.length < MAX_TIMES && (
          <div>
            <Button
              variant="secondary"
              onClick={() => setTimes((cur) => [...cur, nextTimeIdea(cur)])}
            >
              <Plus aria-hidden="true" className="size-4" />
              Add a time
            </Button>
          </div>
        )}
      </fieldset>

      <Field label="Note (optional)">
        {(p) => (
          <TextArea
            {...p}
            rows={2}
            value={note}
            maxLength={300}
            placeholder="e.g. with food"
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
