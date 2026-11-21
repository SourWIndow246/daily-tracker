import { useState } from 'react'
import { cycleTrackerOn, setSettings, useSettings } from '@/core/settings'
import { Card } from '@/ui/Card'
import { Field } from '@/ui/Field'
import { GenderPicker } from '@/ui/GenderPicker'
import { TextInput } from '@/ui/TextInput'
import { Toggle } from '@/ui/Toggle'

/** Name, gender and the cycle tracker switch. Every change is saved straight away. */
export function ProfileSection() {
  const settings = useSettings()
  // While typing we show the draft; otherwise the stored value (which may load a moment late).
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <Card>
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
      </div>
    </Card>
  )
}
