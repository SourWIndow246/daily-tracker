import { useState } from 'react'
import { success } from '@/core/haptics'
import { upsertForDate } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { useToast } from '@/ui/Toast'
import { MOOD_LABELS } from './constants'
import { toMoodInput } from './inputs'
import { MoodFields, type MoodDraft } from './MoodFields'

/** Quick-add form: pick mood and energy, save. Nothing is preselected or written until Save. */
export function MoodQuickAdd({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const { toast } = useToast()
  const [draft, setDraft] = useState<MoodDraft>({ mood: null, energy: null, tags: [], note: '' })
  const [busy, setBusy] = useState(false)
  const ready = draft.mood !== null && draft.energy !== null
  const save = async () => {
    if (draft.mood === null || draft.energy === null) return
    setBusy(true)
    try {
      await upsertForDate(
        'moodLogs',
        date,
        toMoodInput(date, { ...draft, mood: draft.mood, energy: draft.energy }),
      )
      success()
      toast({ message: `Mood saved: ${MOOD_LABELS[draft.mood - 1]}` })
      onDone()
    } catch {
      toast({ message: 'Could not save your mood.', tone: 'error' })
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <MoodFields compact value={draft} knownTags={[]} onChange={setDraft} />
      <Button block disabled={!ready || busy} onClick={() => void save()}>
        Save mood
      </Button>
    </div>
  )
}
