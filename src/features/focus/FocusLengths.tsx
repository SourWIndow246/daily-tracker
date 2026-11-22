import { setSettings, useSettings } from '@/core/settings'
import { NumberStepper } from '@/ui/NumberStepper'

/** Focus and break lengths, kept on this device. */
export function FocusLengths() {
  const { focus } = useSettings()
  const save = (patch: Partial<typeof focus>) => void setSettings({ focus: { ...focus, ...patch } })
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0">Focus</span>
        <NumberStepper
          label="focus minutes"
          value={focus.minutes}
          min={5}
          max={180}
          step={5}
          format={(n) => `${n} min`}
          onChange={(n) => save({ minutes: n })}
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0">Break</span>
        <NumberStepper
          label="break minutes"
          value={focus.breakMinutes}
          min={1}
          max={60}
          step={1}
          format={(n) => `${n} min`}
          onChange={(n) => save({ breakMinutes: n })}
        />
      </div>
    </div>
  )
}
