import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Minus, Plus } from 'lucide-react'
import { todayKey } from '@/core/dates'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { IconButton } from '@/ui/IconButton'
import { TextInput } from '@/ui/TextInput'
import {
  formatNumber,
  parseNumberInput,
  parseWeightInput,
  weightRangeMessage,
  type WeightUnit,
} from './units'

/** Size of the nudge buttons, in the viewer's unit. */
export const WEIGHT_STEP = 0.1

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
  /**
   * Most recent logged weight (kg). Prefills the field (selected on focus, so typing replaces it)
   * and stays in the field after a save so a similar weigh-in is one tap away.
   */
  prefillKg?: number
  /** Focus the field and select its content when the form mounts (for sheets). */
  autoSelect?: boolean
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
  prefillKg,
  autoSelect,
  full,
  minDate,
  layout = 'stack',
  submitLabel,
  onSubmit,
}: WeightFormProps) {
  const startKg = initial?.weightKg ?? prefillKg
  const [text, setText] = useState(startKg === undefined ? '' : formatNumber(startKg, unit))
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!autoSelect) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [autoSelect])
  const [day, setDay] = useState(date)
  const [time, setTime] = useState(initial?.time ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    // Untouched text keeps the stored kg: lb round-trips (72.4 -> "159.6" -> 72.394) would drift it.
    const unchanged = initial !== undefined && text.trim() === formatNumber(initial.weightKg, unit)
    const kg = unchanged ? initial.weightKg : parseWeightInput(text, unit)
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
      if (!full) setText(formatNumber(kg, unit))
    } finally {
      setBusy(false)
    }
  }

  function nudge(dir: -1 | 1) {
    const current =
      parseNumberInput(text) ?? (startKg === undefined ? null : Number(formatNumber(startKg, unit)))
    if (current === null) return
    const next = Math.max(0.1, Math.round((current + dir * WEIGHT_STEP) * 10) / 10)
    setText(next.toFixed(1))
    setError(undefined)
  }

  const field = (
    <Field label={`Weight (${unit})`} error={error} className="min-w-0 flex-1">
      {(p) => (
        <TextInput
          {...p}
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder={unit === 'kg' ? 'e.g. 72.5' : 'e.g. 160.0'}
          value={text}
          ref={inputRef}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setText(e.target.value)}
        />
      )}
    </Field>
  )

  const weightField = (
    <div
      className={
        layout === 'inline'
          ? 'flex min-w-[13rem] flex-1 items-start gap-2'
          : 'flex items-start gap-2'
      }
    >
      <IconButton
        icon={Minus}
        variant="secondary"
        label={`Decrease weight by ${WEIGHT_STEP} ${unit}`}
        className="mt-[1.625rem]"
        onClick={() => nudge(-1)}
      />
      {field}
      <IconButton
        icon={Plus}
        variant="secondary"
        label={`Increase weight by ${WEIGHT_STEP} ${unit}`}
        className="mt-[1.625rem]"
        onClick={() => nudge(1)}
      />
    </div>
  )

  if (layout === 'inline') {
    return (
      <form
        onSubmit={(e) => void submit(e)}
        noValidate
        className="flex flex-wrap items-start gap-2"
      >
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
