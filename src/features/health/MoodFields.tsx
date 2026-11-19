import { useId, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { Field } from '@/ui/Field'
import { Scale, type ScaleValue } from '@/ui/Scale'
import { TextArea } from '@/ui/TextArea'
import { TextInput } from '@/ui/TextInput'
import { DEFAULT_TAGS, ENERGY_LABELS, MOOD_LABELS } from './constants'
import { MoodFace } from './MoodFace'

export interface MoodDraft {
  mood: number | null
  energy: number
  tags: string[]
  note: string
}

interface Props {
  value: MoodDraft
  onChange: (next: MoodDraft) => void
  /** Tags used on any day, so custom tags stay available. */
  knownTags: readonly string[]
}

export function MoodFields({ value, onChange, knownTags }: Props) {
  const [extra, setExtra] = useState('')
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
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Mood</span>
        <Scale
          label="Mood"
          value={value.mood}
          labels={MOOD_LABELS}
          onChange={(m: ScaleValue) => onChange({ ...value, mood: m })}
          renderOption={(n) => <MoodFace value={n} />}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Energy</span>
        <Scale
          label="Energy"
          value={value.energy}
          labels={ENERGY_LABELS}
          onChange={(e: ScaleValue) => onChange({ ...value, energy: e })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium" id={tagsLabelId}>
          Tags
        </span>
        <div role="group" aria-labelledby={tagsLabelId} className="flex flex-wrap gap-2">
          {all.map((tag) => (
            <Chip key={tag} selected={value.tags.includes(tag)} onClick={() => toggle(tag)}>
              {tag}
            </Chip>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <Field label="Add a tag" className="flex-1">
            {(p) => (
              <TextInput
                {...p}
                value={extra}
                maxLength={24}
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
          <Button variant="secondary" onClick={addTag}>
            <Plus aria-hidden="true" className="size-4" />
            Add
          </Button>
        </div>
      </div>
      <Field label="Note (optional)">
        {(p) => (
          <TextArea
            {...p}
            rows={2}
            value={value.note}
            onChange={(e) => onChange({ ...value, note: e.target.value })}
          />
        )}
      </Field>
    </div>
  )
}
