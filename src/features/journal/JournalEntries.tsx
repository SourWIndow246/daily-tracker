import { Stagger, StaggerItem } from '@/ui/Reveal'
import { useState } from 'react'
import { NotebookPen } from 'lucide-react'
import { fromKey } from '@/core/dates'
import type { JournalEntry } from '@/core/types'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { SafeMarkdown } from '@/ui/SafeMarkdown'
import { snippet, splitHighlight } from './logic'

export const PAGE_SIZE = 20

const dateFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {splitHighlight(text, query).map((p, i) =>
        p.match ? (
          <mark key={i} className="rounded-sm bg-accent/20 px-0.5 text-ink">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  )
}

function EntryCard({ entry, query }: { entry: JournalEntry; query: string }) {
  const [open, setOpen] = useState(false)
  const heading = dateFmt.format(fromKey(entry.date))
  return (
    <StaggerItem as="li" className="card shadow-1 rounded-lg border border-line bg-surface p-4">
      <h3 className="mb-1 text-base font-medium">{heading}</h3>
      {open ? (
        <SafeMarkdown source={entry.body} />
      ) : (
        <p className="whitespace-pre-line break-words text-ink-muted">
          <Highlighted text={snippet(entry.body, query)} query={query} />
        </p>
      )}
      <Button
        variant="ghost"
        className="-ml-3 mt-1"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? 'Show less' : 'Read entry'}
        <span className="sr-only"> from {heading}</span>
      </Button>
    </StaggerItem>
  )
}

/** Past entries, 20 at a time. `entries` must already be filtered and sorted. */
export function JournalEntries({
  entries,
  query,
}: {
  entries: readonly JournalEntry[]
  query: string
}) {
  const [shown, setShown] = useState(PAGE_SIZE)

  if (entries.length === 0) {
    return query.trim() ? (
      <EmptyState title="No entries match" description={`Nothing found for "${query.trim()}".`} />
    ) : (
      <EmptyState
        icon={NotebookPen}
        title="No earlier entries yet"
        description="Past days will collect here once you have written a few."
      />
    )
  }

  return (
    <>
      <Stagger as="ul" className="flex flex-col gap-3">
        {entries.slice(0, shown).map((e) => (
          <EntryCard key={e.id} entry={e} query={query} />
        ))}
      </Stagger>
      {entries.length > shown && (
        <Button variant="secondary" className="mt-3" onClick={() => setShown((n) => n + PAGE_SIZE)}>
          Show {Math.min(PAGE_SIZE, entries.length - shown)} more
        </Button>
      )}
    </>
  )
}
