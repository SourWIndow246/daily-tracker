import { hoursBetween } from '@/core/dates'
import { select } from '@/core/haptics'
import { Field } from '@/ui/Field'
import { Scale, type ScaleValue } from '@/ui/Scale'
import { TextInput } from '@/ui/TextInput'
import { SLEEP_QUALITY_LABELS } from './constants'
import { goalSummary } from './health.logic'
import { fmtMinutes } from './naps.logic'

export interface SleepDraft {
  bedTime: string
  wakeTime: string
  quality: number | null
}

const fmtHours = (h: number) => `${Number(h.toFixed(2))} h`

interface Props {
  value: SleepDraft
  onChange: (next: SleepDraft) => void
  goalHours: number
  /** Only true for saved data. Suggested times never get a goal verdict. */
  confirmed?: boolean
  /** The day's naps, counted toward the goal. */
  napMinutes?: number
}

export function SleepFields({
  value,
  onChange,
  goalHours,
  confirmed = true,
  napMinutes = 0,
}: Props) {
  const valid = /^\d{2}:\d{2}$/.test(value.bedTime) && /^\d{2}:\d{2}$/.test(value.wakeTime)
  const hours = valid ? hoursBetween(value.bedTime, value.wakeTime) : null
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Bed time">
          {(p) => (
            <TextInput
              {...p}
              type="time"
              value={value.bedTime}
              onChange={(e) => onChange({ ...value, bedTime: e.target.value })}
            />
          )}
        </Field>
        <Field label="Wake time">
          {(p) => (
            <TextInput
              {...p}
              type="time"
              value={value.wakeTime}
              onChange={(e) => onChange({ ...value, wakeTime: e.target.value })}
            />
          )}
        </Field>
      </div>
      <p className="text-sm">
        {hours === null ? (
          'Set both times to see your total.'
        ) : (
          <>
            <span className="tabular font-display text-2xl font-semibold">{fmtHours(hours)}</span>
            <span className="ml-2 text-ink-muted">
              {napMinutes > 0 && `+ ${fmtMinutes(napMinutes)} napping. `}
              {confirmed
                ? goalSummary(hours + napMinutes / 60, goalHours)
                : 'Adjust the times if they are off.'}
            </span>
          </>
        )}
      </p>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Quality</span>
        <Scale
          label="Sleep quality"
          value={value.quality}
          labels={SLEEP_QUALITY_LABELS}
          onChange={(q: ScaleValue) => {
            select()
            onChange({ ...value, quality: q })
          }}
        />
      </div>
    </div>
  )
}
