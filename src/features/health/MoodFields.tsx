import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, NotebookPen, Plus, Tag } from 'lucide-react'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { Field } from '@/ui/Field'
import { select } from '@/core/haptics'
import { Scale, type ScaleValue } from '@/ui/Scale'
import { TextArea } from '@/ui/TextArea'
import { TextInput } from '@/ui/TextInput'
import { DEFAULT_TAGS, ENERGY_LABELS, MOOD_LABELS } from './constants'
import { Collapse } from './Collapse'
import { MoodFace } from './MoodFace'

export interface MoodDraft {
  mood: number | null
  energy: number | null
  tags: string[]
  note: string
}

interface Props {
  value: MoodDraft
  onChange: (next: MoodDraft) => void
  /** Tags used on any day, so custom tags stay available. */
  knownTags: readonly string[]
  /** Tuck tags and the note behind one "Tags and note" button (Today widget). */
  compact?: boolean
}

export function MoodFields({ value, onChange, knownTags, compact = false }: Props) {
  const [extrasOpen, setExtrasOpen] = useState(
    !compact || value.tags.length > 0 || value.note !== '',
  )
  const [extra, setExtra] = useState('')
  const [noteOpen, setNoteOpen] = useState(value.note !== '')
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const openedByUser = useRef(false)
  useEffect(() => {
    if (noteOpen && openedByUser.current) noteRef.current?.focus()
  }, [noteOpen])
  const tagsLabelId = useId()
  const all = [...new Set([...DEFAULT_TAGS, ...knownTags, ...value.tags])]
  const toggle = (tag: string) =>
    onChange({
      ...value,
      tags: value.tags.includes(tag) ? value.tags.filter((t) => t !== tag) : [...value.tags, tag],
    })
  const addTag = () => {
    const tag = extra.trim().toLowerCase()
    if (!tag) return
    setExtra('')
    if (!value.tags.includes(tag)) onChange({ ...value, tags: [...value.tags, tag] })
  }
  const rest = (
    <>
      <div className={compact ? 'flex items-center gap-3' : 'flex flex-col gap-1.5'}>
        <span className={compact ? 'w-14 shrink-0 text-sm text-ink-muted' : 'text-sm font-medium'}>
          Energy
        </span>
        <Scale
          label="Energy"
          value={value.energy}
          labels={ENERGY_LABELS}
          className={compact ? 'min-w-0 flex-1 gap-1.5' : undefined}
          onChange={(e: ScaleValue) => {
            select()
            onChange({ ...value, energy: e })
          }}
        />
      </div>
      {compact && (
        <Button
          variant="ghost"
          className="-ml-2 self-start"
          aria-expanded={extrasOpen}
          onClick={() => setExtrasOpen((o) => !o)}
        >
          <Tag aria-hidden="true" className="size-4" />
          {extrasOpen ? 'Hide tags and note' : 'Add tags or a note'}
          <ChevronDown
            aria-hidden="true"
            className={`size-4 transition-transform duration-200 ${extrasOpen ? 'rotate-180' : ''}`}
          />
        </Button>
      )}
      <Collapse show={extrasOpen}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium" id={tagsLabelId}>
              Tags
            </span>
            <div role="group" aria-labelledby={tagsLabelId} className="flex flex-wrap gap-1.5">
              {all.map((tag) => (
                <Chip
                  key={tag}
                  selected={value.tags.includes(tag)}
                  size="sm"
                  onClick={() => toggle(tag)}
                >
                  {tag}
                </Chip>
              ))}
            </div>
            <div className="flex items-center gap-2 [&_label]:sr-only">
              <Field label="Add a tag" className="flex-1">
                {(p) => (
                  <TextInput
                    {...p}
                    value={extra}
                    maxLength={24}
                    placeholder="Add a tag"
                    className="min-h-10!"
                    onChange={(e) => setExtra(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addTag()
                      }
                    }}
                  />
                )}
              </Field>
              <Button variant="secondary" className="min-h-10!" onClick={addTag}>
                <Plus aria-hidden="true" className="size-4" />
                Add
              </Button>
            </div>
          </div>
          {noteOpen ? (
            <Field label="Note (optional)">
              {(p) => (
                <TextArea
                  {...p}
                  rows={2}
                  maxLength={5000}
                  ref={noteRef}
                  value={value.note}
                  onChange={(e) => onChange({ ...value, note: e.target.value })}
                />
              )}
            </Field>
          ) : (
            <Button
              variant="ghost"
              className="-ml-2 self-start"
              onClick={() => {
                openedByUser.current = true
                setNoteOpen(true)
              }}
            >
              <NotebookPen aria-hidden="true" className="size-4" />
              Add a note
            </Button>
          )}
        </div>
      </Collapse>
    </>
  )
  return (
    <div className={compact ? 'flex flex-col gap-3' : 'flex flex-col gap-4'}>
      <div className="flex flex-col gap-1.5">
        {!compact && <span className="text-sm font-medium">Mood</span>}
        <Scale
          label="Mood"
          value={value.mood}
          labels={MOOD_LABELS}
          onChange={(m: ScaleValue) => {
            select()
            onChange({ ...value, mood: m })
          }}
          quiet
          renderOption={(n) => <MoodFace value={n} />}
        />
      </div>
      {compact ? (
        // Progressive disclosure: energy, tags and note only appear once a mood is picked.
        <Collapse show={value.mood !== null}>
          <div className="flex flex-col gap-3">{rest}</div>
        </Collapse>
      ) : (
        rest
      )}
    </div>
  )
}
