import { useEffect, useRef } from 'react'
import { useForDate } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Skeleton } from '@/ui/Skeleton'
import { TextArea } from '@/ui/TextArea'
import { useToast } from '@/ui/Toast'
import { useJournalAutosave } from './useJournalAutosave'

function Form({
  date,
  initialBody,
  onDone,
}: {
  date: DateKey
  initialBody: string
  onDone: () => void
}) {
  const { body, setBody, flush } = useJournalAutosave(date, initialBody)
  const { toast } = useToast()
  const area = useRef<HTMLTextAreaElement>(null)
  // The sheet opens for writing, so put the cursor in the box.
  useEffect(() => area.current?.focus(), [])
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void flush().then(() => {
          if (body.trim()) toast({ message: 'Journal saved', tone: 'success' })
          onDone()
        })
      }}
    >
      <TextArea
        ref={area}
        aria-label="Journal entry"
        placeholder="How was today?"
        rows={6}
        maxLength={200000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <Button type="submit" block>
        Save entry
      </Button>
    </form>
  )
}

/** Quick add: write today's journal entry (continues an existing one). */
export function QuickAddJournal({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const entry = useForDate('journal', date)
  if (entry === undefined) return <Skeleton className="h-40 w-full" />
  return <Form key={date} date={date} initialBody={entry?.body ?? ''} onDone={onDone} />
}
