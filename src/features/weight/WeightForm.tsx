import { useState, type FormEvent } from 'react'
import { todayKey } from '@/core/dates'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import { formatNumber, parseWeightInput, weightRangeMessage, type WeightUnit } from './units'

export interface WeightValues {
  weightKg: number
  date: DateKey
  time: string | undefined
  note: string | undefined
}

export interface WeightFormProps {
  date: DateKey
  unit: WeightUnit
  initial?: { weightKg: number; time?: string | undefined; note?: string | undefined }
  /** Edit mode: also shows date, time and note. */
  full?: boolean
  /** Earliest date the edit form accepts. */
  minDate?: DateKey
  /** Inline puts the input and the button on one row (Today card). */
  layout?: 'stack' | 'inline'
  submitLabel: string
  onSubmit: (values: WeightValues) => Promise<void> | void
}

/**
 * Weight entry. The number field opens the decimal keypad on phones (inputMode="decimal"), accepts a
 * comma as the decimal mark, and is read in the viewer's unit; callers always receive kilograms.
 */
export function WeightForm({
  date,
  unit,
  initial,
  full,
  minDate,
  layout = 'stack',
  submitLabel,
  onSubmit,
}: WeightFormProps) {
  const [text, setText] = useState(initial ? formatNumber(initial.weightKg, unit) : '')
  const [day, setDay] = useState(date)
  const [time, setTime] = useState(initial?.time ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const kg = parseWeightInput(text, unit)
    if (kg === null) {
      setError(weightRangeMessage(unit))
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      await onSubmit({
        weightKg: kg,
        date: day,
        time: time || undefined,
        note: note.trim() || undefined,
      })
      if (!full) setText('')
    } finally {
      setBusy(false)
    }
  }

  const weightField = (
    <Field
      label={`Weight (${unit})`}
      error={error}
      className={layout === 'inline' ? 'min-w-0 flex-1' : ''}
    >
      {(p) => (
        <TextInput
          {...p}
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder={unit === 'kg' ? 'e.g. 72.5' : 'e.g. 160.0'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      )}
    </Field>
  )

  if (layout === 'inline') {
    return (
      <form onSubmit={(e) => void submit(e)} noValidate className="flex items-start gap-2">
        {weightField}
        {/* The label sits above the input, so the button is pushed down to line up with it. */}
        <Button type="submit" className="mt-[1.625rem] shrink-0" disabled={busy}>
          {submitLabel}
        </Button>
      </form>
    )
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
      {weightField}
      {full && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              {(p) => (
                <TextInput
                  {...p}
                  type="date"
                  min={minDate}
                  max={todayKey()}
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                />
              )}
            </Field>
            <Field label="Time (optional)">
              {(p) => (
                <TextInput
                  {...p}
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              )}
            </Field>
          </div>
          <Field label="Note (optional)">
            {(p) => (
              <TextInput
                {...p}
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Field>
        </>
      )}
      <Button type="submit" block disabled={busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
