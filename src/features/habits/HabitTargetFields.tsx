import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import { Toggle } from '@/ui/Toggle'
import { MAX_UNIT_LENGTH, type TargetFieldsValue } from './habits.count'

export interface HabitTargetFieldsProps {
  value: TargetFieldsValue
  onChange: (next: TargetFieldsValue) => void
  /** Error from `parseTargetFields`, shown under the matching field. */
  error?: { field: 'target' | 'unit'; message: string } | undefined
}

/**
 * "Track a number" option for the habit form: a daily target and a unit, so a habit can be
 * "Read 20 pages" with progress instead of just done / not done. Controlled; the form owns the
 * state and validates with `parseTargetFields` on save.
 */
export function HabitTargetFields({ value, onChange, error }: HabitTargetFieldsProps) {
  const set = (patch: Partial<TargetFieldsValue>) => onChange({ ...value, ...patch })
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 border-0 p-0">
      <legend className="sr-only">Track a number</legend>
      <Toggle label="Track a number" pressed={value.on} onPressedChange={(on) => set({ on })} />
      <p className="-mt-2 text-sm text-ink-muted">
        Count towards a goal each day, like 20 pages or 10,000 steps.
      </p>
      {value.on && (
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <Field label="Daily target" error={error?.field === 'target' ? error.message : undefined}>
            {(p) => (
              <TextInput
                {...p}
                value={value.target}
                inputMode="numeric"
                autoComplete="off"
                placeholder="20"
                onChange={(e) => set({ target: e.target.value })}
              />
            )}
          </Field>
          <Field
            label="Unit"
            hint="Optional, e.g. pages"
            error={error?.field === 'unit' ? error.message : undefined}
          >
            {(p) => (
              <TextInput
                {...p}
                value={value.unit}
                maxLength={MAX_UNIT_LENGTH}
                autoComplete="off"
                placeholder="pages"
                onChange={(e) => set({ unit: e.target.value })}
              />
            )}
          </Field>
        </div>
      )}
    </fieldset>
  )
}
