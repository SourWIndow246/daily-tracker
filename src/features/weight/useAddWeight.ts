import { useCallback } from 'react'
import { useSettings } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { useToast } from '@/ui/Toast'
import { formatWeight } from './units'
import { addWeight } from './weight.data'

/** Saves a manual weigh-in for `date` and confirms it in the viewer's unit. Throws if the save fails. */
export function useAddWeight(date: DateKey): (weightKg: number) => Promise<void> {
  const { toast } = useToast()
  const { weightUnit } = useSettings()
  return useCallback(
    async (weightKg: number) => {
      try {
        await addWeight({ date, weightKg })
      } catch (e) {
        toast({ message: 'Could not save that weight. Try again.', tone: 'error' })
        throw e
      }
      toast({ message: `Logged ${formatWeight(weightKg, weightUnit)}`, tone: 'success' })
    },
    [date, toast, weightUnit],
  )
}
