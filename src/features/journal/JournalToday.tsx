import { useState } from 'react'
import { motion } from 'motion/react'
import { todayKey } from '@/core/dates'
import { useForDate } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { Card } from '@/ui/Card'
import { SectionHeader } from '@/ui/SectionHeader'
import { Skeleton } from '@/ui/Skeleton'
import { TextArea } from '@/ui/TextArea'
import { DURATION } from '@/ui/motionTokens'
import { useJournalAutosave } from './useJournalAutosave'

function Writer({ date, initialBody }: { date: DateKey; initialBody: string }) {
  const { body, setBody, state } = useJournalAutosave(date, initialBody)
  const [focused, setFocused] = useState(false)
  return (
    <>
      <TextArea
        aria-label="Journal entry"
        placeholder="How was today?"
        rows={focused ? 5 : 2}
        maxLength={200000}
        className="mt-2 max-h-64 resize-none"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      <p role="status" aria-live="polite" className="mt-1 h-5 text-right text-sm text-ink-muted">
        {state === 'saved' && (
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: DURATION.fast }}
          >
            Saved
          </motion.span>
        )}
      </p>
    </>
  )
}

/** Tap-to-write card: a real text area that expands on focus and saves as you type. */
export function JournalToday({ date }: { date: DateKey }) {
  const entry = useForDate('journal', date)
  const to = date === todayKey() ? '/journal' : `/journal?date=${date}`
  return (
    <Card>
      <SectionHeader title="Journal" to={to} />
      {entry === undefined ? (
        <Skeleton className="mt-2 h-16 w-full" />
      ) : (
        // key resets the writer when the day changes.
        <Writer key={date} date={date} initialBody={entry?.body ?? ''} />
      )}
    </Card>
  )
}
