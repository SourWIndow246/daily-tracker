import { useState, type FormEvent } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { CategoryColor } from '@/core/types'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import { CountRing } from './CountRing'
import {
  MAX_COUNT,
  clampCount,
  formatCount,
  progressText,
  quickIncrements,
  stepFor,
} from './habits.count'

export interface CountAdjusterProps {
  value: number
  target: number
  unit?: string | undefined
  color: CategoryColor
  /** Called with the new absolute count for the day. */
  onChange: (next: number) => void
  /** Quick -/+ buttons add this delta to the stored count; falls back to `onChange`. */
  onAdd?: (delta: number) => void
  /** Called after an exact amount is typed in, so the sheet can close. */
  onSet?: () => void
}

/**
 * Body of the long-press sheet for a count habit: the current progress, quick -/+ amounts sized to
 * the target, and a field to type an exact amount for the day.
 */
export function CountAdjuster({
  value,
  target,
  unit,
  color,
  onChange,
  onAdd,
  onSet,
}: CountAdjusterProps) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  const step = stepFor(target)
  const quick = quickIncrements(target)
  const add = (delta: number) => (onAdd ? onAdd(delta) : onChange(clampCount(value + delta)))

  function submit(e: FormEvent) {
    e.preventDefault()
    const raw = text.replace(/[\s,]/g, '')
    const n = Number(raw)
    if (raw === '' || !Number.isInteger(n) || n < 0 || n > MAX_COUNT) {
      setError(`Enter a whole number from 0 to ${formatCount(MAX_COUNT)}.`)
      return
    }
    onChange(n)
    setText('')
    setError(undefined)
    onSet?.()
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <CountRing count={value} target={target} unit={unit} color={color} size={48} plus={false} />
        <p className="tabular min-w-0 flex-1 text-lg font-medium break-words">
          {progressText(value, target, unit)}
        </p>
      </div>
      <div role="group" aria-label="Adjust today's amount" className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          className="min-h-12 min-w-12"
          disabled={value <= 0}
          onClick={() => add(-step)}
        >
          <Minus aria-hidden="true" className="size-4" />
          {formatCount(step)}
          <span className="sr-only">{` remove ${step}`}</span>
        </Button>
        {quick.map((n) => (
          <Button key={n} variant="secondary" className="min-h-12 min-w-12" onClick={() => add(n)}>
            <Plus aria-hidden="true" className="size-4" />
            {formatCount(n)}
            <span className="sr-only">{` add ${n}`}</span>
          </Button>
        ))}
      </div>
      <form onSubmit={submit} noValidate className="flex items-start gap-2">
        <Field label="Set an exact amount" error={error} className="min-w-0 flex-1">
          {(p) => (
            <TextInput
              {...p}
              value={text}
              inputMode="numeric"
              autoComplete="off"
              placeholder={`e.g. ${formatCount(Math.floor(target / 2))}`}
              onChange={(e) => {
                setText(e.target.value)
                setError(undefined)
              }}
            />
          )}
        </Field>
        <Button type="submit" variant="secondary" className="mt-[1.625rem] min-h-11">
          Set
        </Button>
      </form>
    </div>
  )
}
