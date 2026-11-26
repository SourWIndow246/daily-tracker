import { useState, type FormEvent } from 'react'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import type { DateKey } from '@/core/types'
import { categoryColor, parseAmount, toAmountInput } from './logic'

export interface IncomeValues {
  amount: number
  source: string
  note: string | undefined
  date: DateKey
}

export interface IncomeFormProps {
  date: DateKey
  sources: readonly string[]
  initial?: { amount: number; source: string; note?: string }
  submitLabel: string
  /** Show a date picker (edit mode). */
  editableDate?: boolean
  onSubmit: (values: IncomeValues) => Promise<void> | void
}

const NEW = '__new__'
const AMOUNT_ERROR = 'Enter an amount above zero (up to 1,00,00,000) with at most 2 decimals.'

export function IncomeForm({
  date,
  sources,
  initial,
  submitLabel,
  editableDate,
  onSubmit,
}: IncomeFormProps) {
  const [amount, setAmount] = useState(initial ? toAmountInput(initial.amount) : '')
  const [source, setSource] = useState(initial?.source ?? sources[0] ?? 'Other')
  const [custom, setCustom] = useState('')
  const [note, setNote] = useState(initial?.note ?? '')
  const [day, setDay] = useState(date)
  const [error, setError] = useState<string>()
  const [sourceError, setSourceError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const options = sources.includes(source) || source === NEW ? sources : [...sources, source]

  async function submit(e: FormEvent) {
    e.preventDefault()
    const paise = parseAmount(amount)
    const finalSource = source === NEW ? custom.trim() : source
    setError(paise === null ? AMOUNT_ERROR : undefined)
    setSourceError(finalSource ? undefined : 'Name the source.')
    if (paise === null || !finalSource) return
    setBusy(true)
    try {
      await onSubmit({
        amount: paise,
        source: finalSource,
        note: note.trim() || undefined,
        date: day,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Amount received (INR)" error={error}>
        {(p) => (
          <TextInput
            {...p}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        )}
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Source</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((s) => (
            <Chip
              key={s}
              color={categoryColor(s)}
              selected={source === s}
              onClick={() => setSource(s)}
            >
              {s}
            </Chip>
          ))}
          <Chip selected={source === NEW} onClick={() => setSource(NEW)}>
            New source
          </Chip>
        </div>
        {source === NEW && (
          <Field label="Source name" error={sourceError}>
            {(p) => (
              <TextInput
                {...p}
                maxLength={30}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
              />
            )}
          </Field>
        )}
      </fieldset>
      <Field label="Note">
        {(p) => (
          <TextInput
            {...p}
            maxLength={120}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>
      {editableDate && (
        <Field label="Date">
          {(p) => (
            <TextInput {...p} type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          )}
        </Field>
      )}
      <Button type="submit" block disabled={busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
