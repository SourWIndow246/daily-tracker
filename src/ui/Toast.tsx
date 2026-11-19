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
import { AnimatePresence, motion } from 'motion/react'
import { cn } from './cn'
import { CAN_ANIMATE, EASE_OUT, spring } from './motionTokens'

export interface ToastOptions {
  message: string
  tone?: 'info' | 'success' | 'error'
  action?: { label: string; onClick: () => void }
  /** ms before auto-dismiss; 0 keeps it until dismissed. Default 4000 (8000 with an action). */
  duration?: number
}

interface ToastItem extends ToastOptions {
  id: number
  /** Resolved auto-dismiss time in ms (0 = stays). */
  ms: number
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

/** AnimatePresence holds removed nodes for their exit; tests need them gone at once. */
const presence = (kids: ReactNode) =>
  CAN_ANIMATE ? <AnimatePresence initial={false}>{kids}</AnimatePresence> : kids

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
      const duration = opts.duration ?? (opts.action ? 8000 : 4000)
      setItems((prev) => [...prev.slice(-2), { ...opts, id, ms: duration }])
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
        {presence(
          items.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                CAN_ANIMATE
                  ? {
                      opacity: 0,
                      y: 8,
                      scale: 0.98,
                      transition: { duration: 0.16, ease: EASE_OUT },
                    }
                  : undefined
              }
              transition={spring.snappy}
              role={item.tone === 'error' ? 'alert' : undefined}
              className={cn(
                'shadow-3 pointer-events-auto relative flex min-h-11 w-full overflow-hidden max-w-md items-center gap-3 rounded-md border px-4 py-2 text-sm',
                'bg-ink text-bg border-ink',
                item.tone === 'error' && 'border-danger',
              )}
            >
              <span className="flex-1">{item.message}</span>
              {item.action && (
                <button
                  type="button"
                  className="press min-h-11 shrink-0 rounded-md bg-bg/15 px-3 font-semibold text-bg hover:bg-bg/25"
                  onClick={() => {
                    item.action?.onClick()
                    dismiss(item.id)
                  }}
                >
                  {item.action.label}
                </button>
              )}
              {CAN_ANIMATE && item.ms > 0 && (
                <motion.span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-bg/40"
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: item.ms / 1000, ease: 'linear' }}
                />
              )}
            </motion.div>
          )),
        )}
      </div>
    </ToastContext.Provider>
  )
}
