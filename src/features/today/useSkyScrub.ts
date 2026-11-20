import { useCallback, useEffect, useRef, useState } from 'react'
import { animate, type AnimationPlaybackControls } from 'motion/react'
import { select } from '@/core/haptics'
import { spring } from '@/ui/motionTokens'
import { boundaryIndex } from './sky'
import { shortestDelta, stepMinute, wrapMinute } from './skyScrub'

export interface SkyScrub {
  /** Previewed minute of the day (whole minutes), or null while showing the real time. */
  preview: number | null
  /** True from grabbing the sky until it is let go; drives the time label. */
  held: boolean
  /** Minute to start a drag from (the previewed minute, or now). Also stops any spring-back. */
  grab: () => number
  scrubTo: (minute: number) => void
  /** Keyboard: one step earlier (-1) or later (+1) than what is showing. */
  step: (dir: 1 | -1) => void
  /** Let go: spring back to the real time (or snap, when not animated). */
  release: () => void
}

/**
 * Holds the previewed time for the island. The preview is a whole-minute number, so React only
 * re-renders when the minute changes; the spring-back is a motion value animation, interruptible
 * by grabbing again. `animated` false (reduced motion, tests) snaps instead of springing.
 */
export function useSkyScrub(nowMinute: number, animated: boolean): SkyScrub {
  const [preview, setPreview] = useState<number | null>(null)
  const [held, setHeld] = useState(false)
  const nowRef = useRef(nowMinute)
  const shown = useRef<number | null>(null) // unrounded value on screen while previewing
  const anim = useRef<AnimationPlaybackControls | null>(null)
  const lastBoundary = useRef(0)

  useEffect(() => {
    nowRef.current = nowMinute
  }, [nowMinute])

  useEffect(
    () => () => {
      anim.current?.stop()
    },
    [],
  )

  const stopAnim = useCallback(() => {
    anim.current?.stop()
    anim.current = null
  }, [])

  const base = useCallback(() => shown.current ?? nowRef.current, [])

  const show = useCallback((minute: number, tick: boolean) => {
    const v = wrapMinute(minute)
    shown.current = v
    const q = Math.floor(v)
    if (tick) {
      const b = boundaryIndex(q)
      if (b !== lastBoundary.current) {
        lastBoundary.current = b
        select()
      }
    }
    setPreview(q)
  }, [])

  const grab = useCallback(() => {
    stopAnim()
    const m = base()
    lastBoundary.current = boundaryIndex(Math.floor(wrapMinute(m)))
    setHeld(true)
    return m
  }, [base, stopAnim])

  const scrubTo = useCallback((minute: number) => show(minute, true), [show])

  const step = useCallback(
    (dir: 1 | -1) => {
      stopAnim()
      const from = base()
      lastBoundary.current = boundaryIndex(Math.floor(wrapMinute(from)))
      setHeld(true)
      show(stepMinute(from, dir), true)
    },
    [base, show, stopAnim],
  )

  const release = useCallback(() => {
    setHeld(false)
    const from = shown.current
    if (from === null) return
    stopAnim()
    const done = () => {
      anim.current = null
      shown.current = null
      setPreview(null)
    }
    if (!animated) return done()
    const to = from + shortestDelta(from, nowRef.current)
    anim.current = animate(from, to, {
      ...spring.gentle,
      restDelta: 0.5,
      onUpdate: (v: number) => {
        shown.current = wrapMinute(v)
        setPreview(Math.floor(wrapMinute(v)))
      },
      onComplete: done,
    })
  }, [animated, stopAnim])

  return { preview, held, grab, scrubTo, step, release }
}
