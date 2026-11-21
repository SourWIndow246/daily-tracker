import { format } from 'date-fns'
import { fromKey } from '@/core/dates'
import type { DateKey, PeriodLog } from '@/core/types'
import { useDeleteWithUndo } from '@/features/health/useDeleteWithUndo'
import { Sheet } from '@/ui/Sheet'
import { LogDayForm } from './LogDayForm'

interface Props {
  /** The day being logged; null keeps the sheet closed. */
  date: DateKey | null
  existing: PeriodLog | undefined
  onClose: () => void
}

/** Log, edit or delete one day. Deleting offers Undo in a toast. */
export function LogDaySheet({ date, existing, onClose }: Props) {
  const del = useDeleteWithUndo('periodLogs')
  return (
    <Sheet
      open={date !== null}
      onOpenChange={(o) => !o && onClose()}
      title={
        date ? `${existing ? 'Edit' : 'Log'} ${format(fromKey(date), 'EEE d MMM')}` : 'Log period'
      }
    >
      {date && (
        <LogDayForm
          key={`${date}-${existing?.id ?? 'new'}`}
          date={date}
          existing={existing}
          onDone={onClose}
          onDelete={(row) => void del(row)}
        />
      )}
    </Sheet>
  )
}
