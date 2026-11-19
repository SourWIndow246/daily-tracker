type Listener = () => void

const listeners = new Set<Listener>()

/** Tiny emitter: repo writes call `notify()`, the sync engine subscribes to schedule a push. */
export const syncBus = {
  notify(): void {
    for (const fn of [...listeners]) fn()
  },
  subscribe(fn: Listener): () => void {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  },
}
