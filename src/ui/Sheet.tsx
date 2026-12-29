import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { X } from 'lucide-react'
import { IconButton } from './IconButton'
import { EASE_OUT, spring } from './motionTokens'

export interface SheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  /**
   * Viewport point (e.g. the tapped button's centre) the dialog grows from on desktop,
   * for a shared-element feel. Ignored on phones, where the sheet rises from the bottom.
   */
  origin?: { x: number; y: number }
  /**
   * Where focus goes when the sheet closes, when that is not the opener (e.g. the section a menu
   * item jumped to). Return null to fall back to the opener.
   */
  focusOnClose?: () => HTMLElement | null
}

const DISMISS_OFFSET = 110
/** px per second. */
const DISMISS_VELOCITY = 600
/** Movement (px) before a press on the header counts as a drag, so its Close button still clicks. */
const DRAG_START = 6

/**
 * Keeps showing the last open content while the sheet animates away. Callers often clear their
 * selection as they close ("editing = null"), which would otherwise empty the sheet mid-exit.
 */
const HoldWhileClosing = memo(
  function HoldWhileClosing({ children }: { open: boolean; children: ReactNode }) {
    return children
  },
  (_, next) => !next.open,
)

/**
 * Bottom sheet below md (drag the handle or header down to dismiss), centred dialog from md up.
 * Focus is trapped and Escape closes. Enter and exit are CSS keyframes (see globals.css); pass `origin` to grow the desktop dialog from a tapped control.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  origin,
  focusOnClose,
}: SheetProps) {
  const y = useMotionValue(0)
  const [dragged, setDragged] = useState(false)
  const content = useRef<HTMLDivElement>(null)
  // The backdrop clears as the sheet is pulled down, so the page behind comes back with the finger.
  const backdrop = useTransform(y, (v) =>
    Math.max(0, 1 - Math.max(0, v) / (content.current?.offsetHeight || 1)),
  )
  const drag = useRef<{
    id: number
    startY: number
    active: boolean
    at: number
    v: number
  } | null>(null)

  // A fresh open starts un-dragged (derived state, reset while rendering).
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setDragged(false)
  }
  // The element that had focus when the sheet opened, so focus can go back there on close.
  const opener = useRef<HTMLElement | null>(null)
  // Layout effects run before Radix moves focus into the dialog, so this still sees the opener.
  useLayoutEffect(() => {
    if (open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    }
  }, [open])
  useEffect(() => {
    if (open) y.set(0)
  }, [open, y])

  // Hand-rolled rather than motion's `drag`: that opts the sheet into layout measuring, which forced
  // an extra style pass over the whole page every time a sheet opened.
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current || !e.isPrimary || e.button !== 0) return
    if (!window.matchMedia('(max-width: 767px)').matches) return
    y.stop()
    drag.current = { id: e.pointerId, startY: e.clientY - y.get(), active: false, at: 0, v: 0 }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    // Let go outside the header, before the drag had captured the mouse.
    if (e.buttons === 0) return onPointerEnd(e)
    const next = e.clientY - d.startY
    if (!d.active) {
      if (Math.abs(next) < DRAG_START) return
      d.active = true
      e.currentTarget.setPointerCapture(e.pointerId)
    } else if (e.timeStamp > d.at) {
      // Smoothed, so one uneven move event does not decide a flick.
      const now = ((Math.max(0, next) - y.get()) / (e.timeStamp - d.at)) * 1000
      d.v = d.v * 0.4 + now * 0.6
    }
    d.at = e.timeStamp
    y.set(Math.max(0, next))
  }
  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    const v = e.timeStamp - d.at > 80 ? 0 : d.v // held still before letting go: not a flick
    const away =
      e.type === 'pointerup' && d.active && (y.get() > DISMISS_OFFSET || v > DISMISS_VELOCITY)
    if (!away) {
      if (y.get() !== 0) void animate(y, 0, spring.sheet)
      return
    }
    setDragged(true)
    const height = content.current?.offsetHeight ?? window.innerHeight
    void animate(y, height, { duration: 0.2, ease: EASE_OUT }).then(() => onOpenChange(false))
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay asChild>
          <motion.div
            data-dragged={dragged}
            style={{ opacity: backdrop }}
            className="sheet-overlay fixed inset-0 z-40 bg-[var(--scrim)]"
          />
        </Dialog.Overlay>
        <Dialog.Content
          asChild
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            const target = focusOnClose?.()
            const el = target?.isConnected ? target : opener.current
            opener.current = null
            if (el?.isConnected && el !== document.body) {
              el.focus()
              return
            }
            const main = document.querySelector<HTMLElement>('main')
            if (main) {
              if (!main.hasAttribute('tabindex')) main.tabIndex = -1
              main.focus({ preventScroll: true })
            }
          }}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <motion.div
            ref={content}
            data-dragged={dragged}
            style={{
              y,
              ...(origin
                ? ({ '--sheet-origin': `${origin.x}px ${origin.y}px` } as CSSProperties)
                : null),
            }}
            className="sheet-content shadow-3 fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col rounded-t-lg border border-line bg-surface md:inset-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-lg"
          >
            <div
              className="touch-none md:cursor-default"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerEnd}
              onPointerCancel={onPointerEnd}
            >
              <div
                aria-hidden="true"
                className="mx-auto mt-2 h-1 w-10 rounded-sm bg-line md:hidden"
              />
              <div className="flex items-start justify-between gap-3 px-4 pt-3">
                <div className="min-w-0">
                  <Dialog.Title className="font-display text-xl font-semibold">
                    <HoldWhileClosing open={open}>{title}</HoldWhileClosing>
                  </Dialog.Title>
                  {description ? (
                    <Dialog.Description className="text-sm text-ink-muted">
                      {description}
                    </Dialog.Description>
                  ) : null}
                </div>
                <Dialog.Close asChild>
                  <IconButton icon={X} label="Close" />
                </Dialog.Close>
              </div>
            </div>
            <div className="overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <HoldWhileClosing open={open}>{children}</HoldWhileClosing>
            </div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
