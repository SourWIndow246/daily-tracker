import { useCallback, useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'
import * as haptics from '@/core/haptics'

export const LONG_PRESS_MS = 450
/** Finger travel (px) beyond which the press is treated as a scroll or swipe, not a hold. */
export const LONG_PRESS_SLOP = 8

/**
 * Long-press (and right-click / context-menu key) detection for a button that also has a normal
 * tap action. Spread `handlers` onto the element. A completed long-press swallows the click that
 * follows it, so holding never triggers the tap action. Moving more than 8px (a scroll) or a
 * pointer cancel (the browser taking over for scrolling) cancels the hold.
 */
export function useLongPress(onLongPress: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)
  const cb = useRef(onLongPress)
  useEffect(() => {
    cb.current = onLongPress
  })

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    start.current = null
  }, [])
  useEffect(() => cancel, [cancel])

  const open = useCallback(() => {
    fired.current = true
    haptics.select()
    cb.current()
  }, [])

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    fired.current = false
    cancel()
    start.current = { x: e.clientX, y: e.clientY }
    timer.current = setTimeout(() => {
      timer.current = null
      open()
    }, LONG_PRESS_MS)
  }
  const onPointerMove = (e: PointerEvent) => {
    const s = start.current
    if (!s) return
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > LONG_PRESS_SLOP) cancel()
  }
  const onClickCapture = (e: MouseEvent) => {
    if (fired.current) {
      fired.current = false
      e.preventDefault()
      e.stopPropagation()
    }
  }
  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault()
    cancel()
    if (!fired.current) open()
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onClickCapture,
    onContextMenu,
  }
}
