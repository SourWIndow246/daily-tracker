import { useState } from 'react'
import { NotebookPen } from 'lucide-react'
import { useForDate } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Sheet } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'
import { SummaryRow } from '@/ui/SummaryRow'
import { OnThisDayLine } from './OnThisDay'
import { QuickAddJournal } from './QuickAddJournal'

/** Today row: a peek at the entry (or a prompt); writing happens in a sheet. */
export function JournalToday({ date }: { date: DateKey }) {
  const entry = useForDate('journal', date)
  const [open, setOpen] = useState(false)
  if (entry === undefined) return <Skeleton className="h-16 w-full" />
  const text = entry?.body.trim() ?? ''
  const has = text !== ''
  return (
    <Card compact>
      <SummaryRow
        icon={NotebookPen}
        label="Journal"
        value={
          has ? (
            <span className="line-clamp-2 whitespace-pre-line">{text}</span>
          ) : (
            'Write about today'
          )
        }
        onClick={() => setOpen(true)}
        action={
          <Button variant={has ? 'ghost' : 'secondary'} onClick={() => setOpen(true)}>
            {has ? 'Edit' : 'Write'}
          </Button>
        }
      />
      <OnThisDayLine date={date} />
      <Sheet open={open} onOpenChange={setOpen} title="Journal">
        <QuickAddJournal date={date} onDone={() => setOpen(false)} />
      </Sheet>
    </Card>
  )
}
