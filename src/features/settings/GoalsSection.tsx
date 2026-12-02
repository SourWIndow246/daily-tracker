import { setSettings, useSettings } from '@/core/settings'
import { Card } from '@/ui/Card'
import { NumberStepper } from '@/ui/NumberStepper'
import { Segmented } from './Segmented'
import { WeightPreferences } from './WeightPreferences'
import { isNative } from '@/core/platform'
import { PhoneStepControl } from '@/features/steps/PhoneStepControl'

const WEEK_START = [
  { value: '1', label: 'Monday' },
  { value: '0', label: 'Sunday' },
] as const

/** Week start, daily goals and weight units. */
export function GoalsSection() {
  const settings = useSettings()
  return (
    <Card>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Week starts on</span>
          <Segmented
            label="Week starts on"
            value={String(settings.weekStartsOn) as '0' | '1'}
            options={WEEK_START}
            onChange={(v) => void setSettings({ weekStartsOn: v === '0' ? 0 : 1 })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium">Daily water goal</span>
          <NumberStepper
            label="glasses per day"
            value={settings.waterGoal}
            min={1}
            max={50}
            format={(n) => `${n} glasses`}
            onChange={(waterGoal) => void setSettings({ waterGoal })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium">Sleep goal</span>
          <NumberStepper
            label="hours of sleep"
            value={settings.sleepGoalHours}
            min={1}
            max={24}
            step={0.5}
            format={(n) => `${n} h`}
            onChange={(sleepGoalHours) => void setSettings({ sleepGoalHours })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium">Daily steps goal</span>
          <NumberStepper
            label="steps per day"
            value={settings.stepsGoal}
            min={1000}
            max={100000}
            step={500}
            format={(n) => `${n.toLocaleString('en-IN')} steps`}
            onChange={(stepsGoal) => void setSettings({ stepsGoal })}
          />
        </div>

        {isNative() && <PhoneStepControl />}
        <WeightPreferences />
      </div>
    </Card>
  )
}
