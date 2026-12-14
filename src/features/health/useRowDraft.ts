import { useState } from 'react'

/**
 * Form draft seeded from a stored row. When the row changes underneath (a Health Connect sync or
 * cloud pull delivers it after mount) the draft is re-seeded, unless the user is mid-edit, so a
 * late arrival is never replaced by defaults and an edit is never clobbered by its own save
 * round-trip. `finishEditing` marks the edit over (call it when the form closes).
 */
export function useRowDraft<R extends { id: string; updatedAt: number } | null, D>(
  row: R,
  seed: (row: R) => D,
) {
  const stamp = row ? `${row.id}:${row.updatedAt}` : ''
  const [draft, setDraft] = useState<D>(() => seed(row))
  const [editing, setEditing] = useState(false)
  const [seen, setSeen] = useState(stamp)
  if (seen !== stamp) {
    setSeen(stamp)
    if (!editing) setDraft(seed(row))
  }
  return {
    draft,
    edit: (next: D) => {
      setEditing(true)
      setDraft(next)
    },
    finishEditing: () => setEditing(false),
  }
}
