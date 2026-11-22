import { useState } from 'react'
import { HabitTargetFields, type HabitTargetFieldsProps } from './HabitTargetFields'
import { parseTargetFields, type TargetFieldsValue } from './habits.count'

type ErrorState = NonNullable<HabitTargetFieldsProps['error']>

/**
 * State for the fields above, so the form only needs a few lines: spread `patch` into the saved
 * data (it clears `target` and `unit` when tracking is switched off) and render `fields`.
 */
export function useTargetFields(habit?: {
  target?: number | undefined
  unit?: string | undefined
}) {
  const [value, setValue] = useState<TargetFieldsValue>({
    on: habit?.target !== undefined,
    target: habit?.target === undefined ? '' : String(habit.target),
    unit: habit?.unit ?? '',
  })
  const [error, setError] = useState<ErrorState>()
  return {
    fields: (
      <HabitTargetFields
        value={value}
        error={error}
        onChange={(v) => {
          setValue(v)
          setError(undefined)
        }}
      />
    ),
    /** Validate; null (with the error shown) when the form must not save yet. */
    resolve(): { target: number | undefined; unit: string | undefined } | null {
      const r = parseTargetFields(value)
      if (!r.ok) {
        setError({ field: r.field, message: r.error })
        return null
      }
      return { target: r.target, unit: r.unit }
    },
  }
}
