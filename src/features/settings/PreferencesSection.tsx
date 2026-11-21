import { useState } from 'react'
import * as RadioGroup from '@radix-ui/react-radio-group'
import { Check } from 'lucide-react'
import { cycleTrackerOn, setSettings, useSettings } from '@/core/settings'
import type { CategoryColor } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { Field } from '@/ui/Field'
import { GenderPicker } from '@/ui/GenderPicker'
import { NumberStepper } from '@/ui/NumberStepper'
import { TextInput } from '@/ui/TextInput'
import { Toggle } from '@/ui/Toggle'
import { catBg, CATEGORY_COLORS } from '@/ui/colors'
import { cn } from '@/ui/cn'
import { Segmented } from './Segmented'
import { WeightPreferences } from './WeightPreferences'

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const

const WEEK_START = [
  { value: '1', label: 'Monday' },
  { value: '0', label: 'Sunday' },
] as const

const COLOR_NAMES: Record<CategoryColor, string> = {
  teal: 'Teal',
  amber: 'Amber',
  rose: 'Rose',
  sky: 'Sky',
  lime: 'Lime',
  violet: 'Violet',
  slate: 'Slate',
  orange: 'Orange',
  emerald: 'Emerald',
  cyan: 'Cyan',
  indigo: 'Indigo',
  fuchsia: 'Fuchsia',
  pink: 'Pink',
  red: 'Red',
  yellow: 'Yellow',
  stone: 'Stone',
}

/** Name, look and feel, week start and daily goals. Every change is saved straight away. */
export function PreferencesSection() {
  const settings = useSettings()
  // While typing we show the draft; otherwise the stored value (which may load a moment late).
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <Card>
      <CardHeader title="You and your app" subtitle="Changes save as you make them." />
      <div className="flex flex-col gap-5">
        <Field label="Your name" hint="Used for the greeting on Today.">
          {(p) => (
            <TextInput
              {...p}
              value={draft ?? settings.name}
              maxLength={80}
              autoComplete="given-name"
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => {
                if (draft === null) return
                const next = draft.trim()
                if (next === settings.name) setDraft(null)
                // Keep showing the draft until the saved value has landed, so it never flickers back.
                else void setSettings({ name: next }).then(() => setDraft(null))
              }}
            />
          )}
        </Field>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Gender</span>
          <GenderPicker
            value={settings.gender}
            onChange={(gender) => void setSettings({ gender })}
          />
          <div className="mt-2 flex flex-col gap-1">
            <Toggle
              label="Cycle tracker"
              pressed={cycleTrackerOn(settings)}
              onPressedChange={(cycleTracking) => void setSettings({ cycleTracking })}
              className="w-full"
            />
            <p className="text-sm text-ink-muted">
              Log periods and see your next one. On for Female by default; anyone can turn it on.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Theme</span>
          <Segmented
            label="Theme"
            value={settings.theme}
            options={THEMES}
            onChange={(theme) => void setSettings({ theme })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Accent colour</span>
          <RadioGroup.Root
            aria-label="Accent colour"
            value={settings.accent}
            onValueChange={(v) => void setSettings({ accent: v as CategoryColor })}
            className="flex flex-wrap gap-2"
          >
            {CATEGORY_COLORS.map((c) => (
              <RadioGroup.Item
                key={c}
                value={c}
                aria-label={COLOR_NAMES[c]}
                className={cn(
                  'flex size-11 items-center justify-center rounded-full border-2 transition-colors',
                  settings.accent === c ? 'border-ink' : 'border-transparent hover:border-line',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn('flex size-8 items-center justify-center rounded-full', catBg[c])}
                >
                  {settings.accent === c && <Check className="size-4 text-accent-ink" />}
                </span>
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
        </div>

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

        <WeightPreferences />
      </div>
    </Card>
  )
}
