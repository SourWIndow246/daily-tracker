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
import { CAN_ANIMATE, EASE_IN, spring } from './motionTokens'

export interface ToastOptions {
  message: string
  tone?: 'info' | 'success' | 'error'
  action?: { label: string; onClick: () => void }
  /** ms before auto-dismiss; 0 keeps it until dismissed. Default 4000 (10000 with an action, which also never goes below 10000). */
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

const MAX_VISIBLE = 2
const ACTION_MIN_MS = 10000

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const { id, ms } = item
  const [paused, setPaused] = useState(false)
  // Slides in from the edge it sits against: the top on phones, the bottom on laptops.
  const [from] = useState(() => (window.innerWidth < 1024 ? -16 : 16))
  const remaining = useRef(ms)
  const bar = useRef<HTMLSpanElement>(null)
  const barAnim = useRef<Animation | null>(null)

  // Auto-dismiss clock: banks the time left whenever it pauses (hover/focus) and resumes from there.
  useEffect(() => {
    if (ms <= 0 || paused) return
    const start = Date.now()
    const t = setTimeout(() => onDismiss(id), Math.max(remaining.current, 0))
    return () => {
      clearTimeout(t)
      remaining.current -= Date.now() - start
    }
  }, [ms, paused, id, onDismiss])

  // The progress bar runs as a Web Animation so it can pause with the clock.
  useEffect(() => {
    const el = bar.current
    if (!el || typeof el.animate !== 'function') return
    barAnim.current = el.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], {
      duration: ms,
      easing: 'linear',
      fill: 'forwards',
    })
    return () => barAnim.current?.cancel()
  }, [ms])
  useEffect(() => {
    const a = barAnim.current
    if (!a) return
    if (paused) a.pause()
    else a.play()
  }, [paused])

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: from, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={
        CAN_ANIMATE
          ? { opacity: 0, y: from / 2, scale: 0.98, transition: { duration: 0.14, ease: EASE_IN } }
          : undefined
      }
      transition={spring.snappy}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false)
      }}
      className={cn(
        'shadow-3 pointer-events-auto relative flex min-h-11 w-full max-w-md items-center gap-3 overflow-hidden rounded-md border px-4 py-2 text-sm',
        'bg-ink text-bg border-ink',
        item.tone === 'error' && 'border-danger',
      )}
    >
      <span className="min-w-0 flex-1 break-words">{item.message}</span>
      {item.action && (
        <button
          type="button"
          className="press min-h-11 shrink-0 rounded-md bg-bg/15 px-3 font-semibold text-bg hover:bg-bg/25"
          onClick={() => {
            item.action?.onClick()
            onDismiss(id)
          }}
        >
          {item.action.label}
        </button>
      )}
      {CAN_ANIMATE && ms > 0 && (
        <span
          ref={bar}
          aria-hidden="true"
          data-testid="toast-progress"
          className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-bg/40"
        />
      )}
    </motion.div>
  )
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((i) => i.id !== id))
  }, [])

  const toast = useCallback((options: ToastOptions | string) => {
    const opts = typeof options === 'string' ? { message: options } : options
    const id = nextId.current++
    let ms = opts.duration ?? (opts.action ? ACTION_MIN_MS : 4000)
    if (opts.action && ms > 0) ms = Math.max(ms, ACTION_MIN_MS)
    setItems((prev) => [...prev.slice(-(MAX_VISIBLE - 1)), { ...opts, id, ms }])
    return id
  }, [])

  const api = useMemo(() => ({ toast, dismiss }), [toast, dismiss])
  const errors = items.filter((i) => i.tone === 'error')
  const render = (list: ToastItem[]) =>
    presence(list.map((item) => <ToastCard key={item.id} item={item} onDismiss={dismiss} />))

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Phones: at the top, clear of open sheets, the keyboard and the tab bar. */}
      <div className="pointer-events-none fixed inset-x-0 top-[calc(0.5rem+env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4 lg:top-auto lg:bottom-6">
        {/* Polite live region for info/success; errors get their own assertive role="alert" region. */}
        <div role="status" aria-live="polite" className="flex w-full flex-col items-center gap-2">
          {render(items.filter((i) => i.tone !== 'error'))}
        </div>
        {errors.length > 0 && (
          <div role="alert" className="flex w-full flex-col items-center gap-2">
            {render(errors)}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}
