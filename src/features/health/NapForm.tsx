import { useState } from 'react'
import { select, success } from '@/core/haptics'
import { create } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { NumberStepper } from '@/ui/NumberStepper'
import { useToast } from '@/ui/Toast'
import { DEFAULT_NAP, fmtMinutes, MAX_NAP, NAP_PRESETS, NAP_STEP } from './naps.logic'

/** Pick a length (one tap, or fine-tune in 5 minute steps) and add it as a nap on `date`. */
export function NapForm({ date, onAdded }: { date: DateKey; onAdded?: () => void }) {
  const { toast } = useToast()
  const [minutes, setMinutes] = useState<number>(DEFAULT_NAP)
  const [busy, setBusy] = useState(false)

  const add = async () => {
    setBusy(true)
    try {
      await create('naps', { date, minutes })
      success()
      onAdded?.()
    } catch {
      toast({ message: 'Could not save the nap.', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Common nap lengths" className="flex flex-wrap gap-2">
        {NAP_PRESETS.map((m) => (
          <Chip
            key={m}
            selected={minutes === m}
            onClick={() => {
              select()
              setMinutes(m)
            }}
          >
            {fmtMinutes(m)}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <NumberStepper
          label="nap length"
          value={minutes}
          onChange={setMinutes}
          min={NAP_STEP}
          max={MAX_NAP}
          step={NAP_STEP}
          format={fmtMinutes}
        />
        <Button variant="secondary" loading={busy} onClick={() => void add()}>
          Add nap
        </Button>
      </div>
    </div>
  )
}
