import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { animate, motion, useDragControls, useMotionValue } from 'motion/react'
import { X } from 'lucide-react'
import { IconButton } from './IconButton'
import { EASE_IN } from './motionTokens'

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
const DISMISS_VELOCITY = 600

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
  const controls = useDragControls()
  const [dragged, setDragged] = useState(false)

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

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-overlay fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px]" />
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
            data-dragged={dragged}
            style={{
              y,
              ...(origin
                ? ({ '--sheet-origin': `${origin.x}px ${origin.y}px` } as CSSProperties)
                : null),
            }}
            drag="y"
            dragControls={controls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > DISMISS_OFFSET || info.velocity.y > DISMISS_VELOCITY) {
                setDragged(true)
                void animate(y, window.innerHeight, { duration: 0.2, ease: EASE_IN }).then(() =>
                  onOpenChange(false),
                )
              }
            }}
            className="sheet-content shadow-3 fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col rounded-t-lg border border-line bg-surface md:inset-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-lg"
          >
            <div
              className="touch-none md:cursor-default"
              onPointerDown={(e) => {
                if (window.matchMedia('(max-width: 767px)').matches) controls.start(e)
              }}
            >
              <div
                aria-hidden="true"
                className="mx-auto mt-2 h-1 w-10 rounded-sm bg-line md:hidden"
              />
              <div className="flex items-start justify-between gap-3 px-4 pt-3">
                <div className="min-w-0">
                  <Dialog.Title className="font-display text-xl font-semibold">
                    {title}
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
              {children}
            </div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
