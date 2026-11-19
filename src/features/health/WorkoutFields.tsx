import { useId } from 'react'
import { Chip } from '@/ui/Chip'
import { Field } from '@/ui/Field'
import { NumberStepper } from '@/ui/NumberStepper'
import { Scale, type ScaleValue } from '@/ui/Scale'
import { TextInput } from '@/ui/TextInput'
import { INTENSITY_LABELS, WORKOUT_TYPES } from './constants'
import type { WorkoutDraft, WorkoutErrors } from './workoutForm'

interface Props {
  value: WorkoutDraft
  onChange: (next: WorkoutDraft) => void
  errors: WorkoutErrors
}

export function WorkoutFields({ value, onChange, errors }: Props) {
  const typeId = useId()
  const minutesId = useId()
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span id={typeId} className="text-sm font-medium">
          Type
        </span>
        <div role="group" aria-labelledby={typeId} className="flex flex-wrap gap-2">
          {WORKOUT_TYPES.map((t) => (
            <Chip
              key={t}
              selected={value.type === t}
              onClick={() => onChange({ ...value, type: t })}
            >
              {t}
            </Chip>
          ))}
        </div>
        {errors.type && (
          <p role="alert" className="text-sm text-danger">
            {errors.type}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <span id={minutesId} className="text-sm font-medium">
          How long
        </span>
        <NumberStepper
          label="Minutes"
          value={value.minutes}
          min={0}
          max={600}
          step={5}
          format={(n) => `${n} min`}
          onChange={(minutes) => onChange({ ...value, minutes })}
        />
        {errors.minutes && (
          <p role="alert" className="text-sm text-danger">
            {errors.minutes}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Intensity</span>
        <Scale
          label="Intensity"
          max={3}
          value={value.intensity}
          labels={INTENSITY_LABELS}
          onChange={(i: ScaleValue) => onChange({ ...value, intensity: i })}
        />
      </div>
      <Field label="Note (optional)">
        {(p) => (
          <TextInput
            {...p}
            maxLength={5000}
            value={value.note ?? ''}
            onChange={(e) => onChange({ ...value, note: e.target.value })}
          />
        )}
      </Field>
    </div>
  )
}
