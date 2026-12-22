import type { DateKey } from '@/core/types'
import { useToast } from '@/ui/Toast'
import { NapForm } from './NapForm'

export function NapQuickAdd({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const { toast } = useToast()
  return (
    <NapForm
      date={date}
      onAdded={() => {
        toast({ message: 'Nap logged', tone: 'success' })
        onDone()
      }}
    />
  )
}
