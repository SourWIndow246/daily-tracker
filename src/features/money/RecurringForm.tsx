import { useState, type FormEvent } from 'react'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import { categoryColor, parseAmount, toAmountInput } from './logic'

export interface RecurringValues {
  amount: number
  category: string
  note: string | undefined
  dayOfMonth: number
}

export interface RecurringFormProps {
  categories: readonly string[]
  initial?: { amount: number; category: string; note?: string; dayOfMonth: number }
  /** Day pre-filled for a new one, usually today's. */
  defaultDay: number
  submitLabel: string
  onSubmit: (values: RecurringValues) => Promise<void> | void
}

const NEW = '__new__'
const AMOUNT_ERROR = 'Enter an amount above zero (up to 1,00,00,000) with at most 2 decimals.'
const DAY_ERROR = 'Pick a day from 1 to 31.'

export function RecurringForm({
  categories,
  initial,
  defaultDay,
  submitLabel,
  onSubmit,
}: RecurringFormProps) {
  const [amount, setAmount] = useState(initial ? toAmountInput(initial.amount) : '')
  const [category, setCategory] = useState(initial?.category ?? categories[0] ?? 'Other')
  const [custom, setCustom] = useState('')
  const [note, setNote] = useState(initial?.note ?? '')
  const [day, setDay] = useState(String(initial?.dayOfMonth ?? defaultDay))
  const [error, setError] = useState<string>()
  const [dayError, setDayError] = useState<string>()
  const [categoryError, setCategoryError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const options =
    categories.includes(category) || category === NEW ? categories : [...categories, category]

  async function submit(e: FormEvent) {
    e.preventDefault()
    const paise = parseAmount(amount)
    const finalCategory = category === NEW ? custom.trim() : category
    const d = /^\d{1,2}$/.test(day.trim()) ? Number(day) : NaN
    const dayOk = d >= 1 && d <= 31
    setError(paise === null ? AMOUNT_ERROR : undefined)
    setCategoryError(finalCategory ? undefined : 'Name the category.')
    setDayError(dayOk ? undefined : DAY_ERROR)
    if (paise === null || !finalCategory || !dayOk) return
    setBusy(true)
    try {
      await onSubmit({
        amount: paise,
        category: finalCategory,
        note: note.trim() || undefined,
        dayOfMonth: d,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Name or note" hint="For example Rent or Netflix.">
        {(p) => (
          <TextInput
            {...p}
            maxLength={120}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>
      <Field label="Amount per month (INR)" error={error}>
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
      <Field
        label="Day of the month"
        hint="On the 29th to 31st, shorter months post on their last day."
        error={dayError}
      >
        {(p) => (
          <TextInput
            {...p}
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        )}
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Category</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((c) => (
            <Chip
              key={c}
              color={categoryColor(c)}
              selected={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
            </Chip>
          ))}
          <Chip selected={category === NEW} onClick={() => setCategory(NEW)}>
            New category
          </Chip>
        </div>
        {category === NEW && (
          <Field label="Category name" error={categoryError}>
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
      <Button type="submit" block disabled={busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
