import { useEffect, useRef, useState } from 'react'
import { upsertForDate } from '@/core/repo'
import type { DateKey } from '@/core/types'

export const AUTOSAVE_MS = 800

export type SaveState = 'idle' | 'saving' | 'saved'

/**
 * Debounced autosave of one day's journal body. Writes once after `AUTOSAVE_MS` of quiet, and
 * flushes on unmount / day change so the last keystrokes are never lost. `flush` saves now.
 * `stored` is the day's text as it is now: when another device changes it and nothing here is
 * waiting to be saved, the editor shows that text instead of writing its own over it later.
 */
export function useJournalAutosave(date: DateKey, stored: string, prompt?: string) {
  const [body, setBody] = useState(stored)
  const [state, setState] = useState<SaveState>('idle')
  const saved = useRef(stored)
  const latest = useRef({ body, prompt })

  useEffect(() => {
    if (latest.current.body !== saved.current) return
    saved.current = stored
    setBody(stored)
  }, [stored])

  const write = (b: string, p: string | undefined) =>
    upsertForDate('journal', date, { date, body: b, prompt: p || undefined })

  useEffect(() => {
    latest.current = { body, prompt }
    if (body === saved.current) return
    setState('saving')
    const t = setTimeout(async () => {
      saved.current = body
      await write(body, prompt)
      setState('saved')
    }, AUTOSAVE_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `write` only closes over `date`
  }, [body, prompt, date])

  useEffect(
    () => () => {
      const { body: b, prompt: p } = latest.current
      if (b !== saved.current) {
        saved.current = b
        void write(b, p)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- flush only when the day changes/unmounts
    [date],
  )

  async function flush(): Promise<void> {
    const { body: b, prompt: p } = latest.current
    if (b === saved.current) return
    saved.current = b
    await write(b, p)
    setState('saved')
  }

  return { body, setBody, state, flush }
}
