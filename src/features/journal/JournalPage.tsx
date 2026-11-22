import { useMemo, useState } from 'react'
import { fromKey } from '@/core/dates'
import { useRows } from '@/core/repo'
import { useSelectedDate } from '@/app/selectedDate'
import { PageHeader } from '@/ui/PageHeader'
import { Skeleton } from '@/ui/Skeleton'
import { TextInput } from '@/ui/TextInput'
import { JournalEntries } from './JournalEntries'
import { JournalEditor } from './JournalEditor'
import { OnThisDaySection } from './OnThisDay'
import { filterEntries } from './logic'

const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })

export default function JournalPage() {
  const { date, isToday } = useSelectedDate()
  const rows = useRows('journal')
  const [query, setQuery] = useState('')

  const past = useMemo(
    () =>
      filterEntries(
        (rows ?? []).filter((r) => r.date !== date && r.body.trim()),
        query,
      ),
    [rows, date, query],
  )

  return (
    <>
      <PageHeader title="Journal" subtitle={isToday ? 'Today' : dayFmt.format(fromKey(date))} />
      <JournalEditor date={date} />

      <OnThisDaySection date={date} />

      <section aria-labelledby="past-h" className="mt-8 flex flex-col gap-3">
        <h2 id="past-h" className="text-lg">
          Past entries
        </h2>
        <TextInput
          type="search"
          aria-label="Search entries"
          placeholder="Search your entries"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {rows ? (
          <JournalEntries entries={past} query={query} />
        ) : (
          <Skeleton className="h-24 w-full" />
        )}
      </section>
    </>
  )
}
