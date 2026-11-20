import { useState } from 'react'
import { setSettings, useSettings } from '@/core/settings'
import { formatNumber, parseWeightInput, weightRangeMessage } from '@/features/weight/units'
import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import { Segmented } from './Segmented'

const UNITS = [
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'lb', label: 'Pounds (lb)' },
] as const

/** Weight unit and the optional goal weight. Weights are stored in kg whichever unit is shown. */
export function WeightPreferences() {
  const { weightUnit, goalWeightKg } = useSettings()
  // The draft is what is being typed; null means "show the saved goal".
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string>()

  const shown = draft ?? (goalWeightKg === null ? '' : formatNumber(goalWeightKg, weightUnit))

  async function saveGoal() {
    if (draft === null) return
    const text = draft.trim()
    if (text === '') {
      setError(undefined)
      await setSettings({ goalWeightKg: null })
      setDraft((cur) => (cur === draft ? null : cur))
      return
    }
    const kg = parseWeightInput(text, weightUnit)
    if (kg === null) {
      setError(weightRangeMessage(weightUnit))
      return
    }
    setError(undefined)
    await setSettings({ goalWeightKg: kg })
    // Only drop the draft if the user has not started typing again while the save was in flight.
    setDraft((cur) => (cur === draft ? null : cur))
  }

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Weight unit</span>
        <Segmented
          label="Weight unit"
          value={weightUnit}
          options={UNITS}
          onChange={(unit) => {
            setError(undefined)
            setDraft(null)
            // Keep the goal the same weight: it is stored in kg, so only the display changes.
            void setSettings({ weightUnit: unit })
          }}
        />
      </div>
      <Field
        label={`Goal weight (${weightUnit})`}
        hint="Optional. Shown as a line on the Weight chart. Leave empty for none."
        error={error}
      >
        {(p) => (
          <TextInput
            {...p}
            inputMode="decimal"
            autoComplete="off"
            placeholder={weightUnit === 'kg' ? 'e.g. 70' : 'e.g. 154'}
            value={shown}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => void saveGoal()}
          />
        )}
      </Field>
    </>
  )
}
