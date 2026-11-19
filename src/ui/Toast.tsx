import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { cn } from './cn'

export interface ToastOptions {
  message: string
  tone?: 'info' | 'success' | 'error'
  action?: { label: string; onClick: () => void }
  /** ms before auto-dismiss; 0 keeps it until dismissed. Default 4000 (8000 with an action). */
  duration?: number
}

interface ToastItem extends ToastOptions {
  id: number
}

interface ToastApi {
  toast: (options: ToastOptions | string) => number
  dismiss: (id: number) => void
}

const ToastContext = createContext<ToastApi | null>(null)

// eslint-disable-next-line react-refresh/only-export-components -- hook and provider belong together
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number) => {
    const t = timers.current.get(id)
    if (t) clearTimeout(t)
    timers.current.delete(id)
    setItems((prev) => prev.filter((i) => i.id !== id))
  }, [])

  const toast = useCallback(
    (options: ToastOptions | string) => {
      const opts = typeof options === 'string' ? { message: options } : options
      const id = nextId.current++
      setItems((prev) => [...prev.slice(-2), { ...opts, id }])
      const duration = opts.duration ?? (opts.action ? 8000 : 4000)
      if (duration > 0)
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), duration),
        )
      return id
    },
    [dismiss],
  )

  useEffect(() => {
    const map = timers.current
    return () => map.forEach((t) => clearTimeout(t))
  }, [])

  const api = useMemo(() => ({ toast, dismiss }), [toast, dismiss])

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Polite live region for info/success; errors are announced assertively via role="alert". */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(9.5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role={item.tone === 'error' ? 'alert' : undefined}
            className={cn(
              'pointer-events-auto flex min-h-11 w-full max-w-md items-center gap-3 rounded-md border px-4 py-2 text-sm',
              'bg-ink text-bg border-ink',
              item.tone === 'error' && 'border-danger',
            )}
          >
            <span className="flex-1">{item.message}</span>
            {item.action && (
              <button
                type="button"
                className="min-h-11 shrink-0 rounded-sm px-2 font-medium underline underline-offset-2"
                onClick={() => {
                  item.action?.onClick()
                  dismiss(item.id)
                }}
              >
                {item.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
