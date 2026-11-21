import * as RadioGroup from '@radix-ui/react-radio-group'
import { Check } from 'lucide-react'
import { setSettings, useSettings } from '@/core/settings'
import type { CategoryColor } from '@/core/types'
import { Card } from '@/ui/Card'
import { catBg, CATEGORY_COLORS } from '@/ui/colors'
import { cn } from '@/ui/cn'
import { COLOR_NAMES } from './sections'
import { Segmented } from './Segmented'

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const

/** Theme and accent colour. */
export function AppearanceSection() {
  const settings = useSettings()
  return (
    <Card>
      <div className="flex flex-col gap-5">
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
      </div>
    </Card>
  )
}
