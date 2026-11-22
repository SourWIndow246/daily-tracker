import { useState, type FormEvent } from 'react'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import { Toggle } from '@/ui/Toggle'
import type { DateKey } from '@/core/types'
import { categoryColor, parseAmount, toAmountInput } from './logic'

export interface ExpenseValues {
  amount: number
  category: string
  note: string | undefined
  date: DateKey
  /** True when "Repeat monthly" was switched on. Only ever set when `allowRepeat`. */
  repeat: boolean
}

export interface ExpenseFormProps {
  date: DateKey
  categories: readonly string[]
  initial?: { amount: number; category: string; note?: string }
  submitLabel: string
  /** Show a date picker (edit mode). */
  editableDate?: boolean
  /** Show the "Repeat monthly" switch (new expenses only). */
  allowRepeat?: boolean
  onSubmit: (values: ExpenseValues) => Promise<void> | void
}

const NEW = '__new__'
const AMOUNT_ERROR = 'Enter an amount above zero (up to 1,00,00,000) with at most 2 decimals.'

export function ExpenseForm({
  date,
  categories,
  initial,
  submitLabel,
  editableDate,
  allowRepeat,
  onSubmit,
}: ExpenseFormProps) {
  const [amount, setAmount] = useState(initial ? toAmountInput(initial.amount) : '')
  const [category, setCategory] = useState(initial?.category ?? categories[0] ?? 'Other')
  const [custom, setCustom] = useState('')
  const [note, setNote] = useState(initial?.note ?? '')
  const [day, setDay] = useState(date)
  const [error, setError] = useState<string>()
  const [categoryError, setCategoryError] = useState<string>()
  const [repeat, setRepeat] = useState(false)
  const [busy, setBusy] = useState(false)

  const options =
    categories.includes(category) || category === NEW ? categories : [...categories, category]

  async function submit(e: FormEvent) {
    e.preventDefault()
    const paise = parseAmount(amount)
    const finalCategory = category === NEW ? custom.trim() : category
    setError(paise === null ? AMOUNT_ERROR : undefined)
    setCategoryError(finalCategory ? undefined : 'Name the category.')
    if (paise === null || !finalCategory) return
    setBusy(true)
    try {
      await onSubmit({
        amount: paise,
        category: finalCategory,
        note: note.trim() || undefined,
        date: day,
        repeat: Boolean(allowRepeat && repeat),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Amount (INR)" error={error}>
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
      {allowRepeat && (
        <Toggle pressed={repeat} onPressedChange={setRepeat} label="Repeat monthly" />
      )}
      <Button type="submit" block disabled={busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
