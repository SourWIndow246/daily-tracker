import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Lightbulb } from 'lucide-react'
import { upsertForDate, useForDate } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { SafeMarkdown } from '@/ui/SafeMarkdown'
import { Skeleton } from '@/ui/Skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/Tabs'
import { TextArea } from '@/ui/TextArea'
import { dailyPrompt } from './logic'

export const AUTOSAVE_MS = 800

type SaveState = 'idle' | 'saving' | 'saved'

function Editor({
  date,
  initialBody,
  initialPrompt,
}: {
  date: DateKey
  initialBody: string
  initialPrompt: string | undefined
}) {
  const [body, setBody] = useState(initialBody)
  const [prompt, setPrompt] = useState(initialPrompt)
  const [mode, setMode] = useState('edit')
  const [state, setState] = useState<SaveState>('idle')
  const saved = useRef(initialBody)
  const latest = useRef({ body, prompt })
  const area = useRef<HTMLTextAreaElement>(null)
  const todaysPrompt = dailyPrompt(date)

  useEffect(() => {
    latest.current = { body, prompt }
    if (body === saved.current) return
    setState('saving')
    const t = setTimeout(async () => {
      saved.current = body
      await upsertForDate('journal', date, { date, body, ...(prompt ? { prompt } : {}) })
      setState('saved')
    }, AUTOSAVE_MS)
    return () => clearTimeout(t)
  }, [body, prompt, date])

  // Leaving the page (or switching day) must not lose the last few keystrokes.
  useEffect(
    () => () => {
      const { body: b, prompt: p } = latest.current
      if (b !== saved.current) {
        saved.current = b
        void upsertForDate('journal', date, { date, body: b, ...(p ? { prompt: p } : {}) })
      }
    },
    [date],
  )

  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [body, mode])

  function insertPrompt() {
    setPrompt(todaysPrompt)
    setBody((b) => `${b.trimEnd() ? `${b.trimEnd()}\n\n` : ''}## ${todaysPrompt}\n\n`)
    setMode('edit')
    area.current?.focus()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2 p-3">
        <p className="flex items-start gap-2 text-sm">
          <Lightbulb aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
          <span>
            <span className="sr-only">Today&apos;s prompt: </span>
            {todaysPrompt}
          </span>
        </p>
        <Button variant="secondary" onClick={insertPrompt}>
          Use prompt
        </Button>
      </div>

      <Tabs value={mode} onValueChange={setMode}>
        <TabsList className="max-w-xs">
          <TabsTrigger value="edit">Edit</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>
        <TabsContent value="edit">
          <TextArea
            ref={area}
            aria-label="Journal entry"
            placeholder="Write a line, or a page. Markdown works."
            rows={6}
            maxLength={200000}
            className="resize-none overflow-hidden"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </TabsContent>
        <TabsContent value="preview">
          {body.trim() ? (
            <SafeMarkdown source={body} />
          ) : (
            <p className="text-sm text-ink-muted">Nothing to preview yet.</p>
          )}
        </TabsContent>
      </Tabs>

      <p role="status" aria-live="polite" className="min-h-5 text-sm text-ink-muted">
        {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : ''}
      </p>
    </div>
  )
}

export function JournalEditor({ date }: { date: DateKey }) {
  const row = useForDate('journal', date)
  if (row === undefined) return <Skeleton className="h-40 w-full" />
  // key resets editor state when the day changes.
  return <Editor key={date} date={date} initialBody={row?.body ?? ''} initialPrompt={row?.prompt} />
}
