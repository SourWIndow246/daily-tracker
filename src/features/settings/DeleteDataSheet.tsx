import { useState } from 'react'
import { deleteCloudData, pauseSync, resumeSync, useSyncSession } from '@/core/sync'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Sheet } from '@/ui/Sheet'
import { TextInput } from '@/ui/TextInput'
import { useToast } from '@/ui/Toast'
import { wipeLocalData } from './dataTransfer'

/** Type-to-confirm deletion. The cloud copy is only touched when its own box is ticked. */
export function DeleteDataSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useSyncSession()
  const { toast } = useToast()
  const [typed, setTyped] = useState('')
  const [alsoCloud, setAlsoCloud] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  function close() {
    setTyped('')
    setAlsoCloud(false)
    setError(undefined)
    onClose()
  }

  async function run() {
    setBusy(true)
    setError(undefined)
    // Hold sync still so a pass cannot re-download or re-upload data while it is being deleted.
    await pauseSync()
    try {
      // Cloud first: if it fails we stop before touching anything, so nothing is half done.
      if (alsoCloud && user) await deleteCloudData()
      await wipeLocalData()
      toast(
        alsoCloud && user ? 'Deleted from this device and the cloud.' : 'Deleted from this device.',
      )
      close()
    } catch (e) {
      setError(
        e instanceof Error && alsoCloud
          ? `Could not delete the cloud copy, so nothing was removed. ${e.message}`
          : 'Something went wrong and nothing was removed. Try again.',
      )
    } finally {
      resumeSync()
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && close()}
      title="Delete all local data?"
      description="This removes every habit, log, task, entry and setting from this device. It cannot be undone, so export a backup first if you might want it. Other devices you are signed in on keep their own copy until you clear them too."
    >
      <div className="flex flex-col gap-4">
        {user && (
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={alsoCloud}
              onChange={(e) => setAlsoCloud(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-accent"
            />
            <span>
              Also delete my copy in the cloud. Without this, your cloud copy stays and will sync
              back to this device. Other signed-in devices keep their own local copy until you clear
              them too.
            </span>
          </label>
        )}
        <Field label="Type DELETE to confirm" error={error}>
          {(p) => (
            <TextInput
              {...p}
              value={typed}
              autoComplete="off"
              autoCapitalize="characters"
              onChange={(e) => setTyped(e.target.value)}
            />
          )}
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="danger" disabled={typed !== 'DELETE' || busy} onClick={() => void run()}>
            Delete everything
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
