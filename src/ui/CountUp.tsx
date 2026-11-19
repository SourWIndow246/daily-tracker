import { useLayoutEffect, useRef } from 'react'
import { animate, useReducedMotion } from 'motion/react'
import { CAN_ANIMATE, EASE_OUT } from './motionTokens'

export interface CountUpProps {
  value: number
  /** Formats each frame, e.g. (n) => `${Math.round(n)}%`. Default rounds to an integer. */
  format?: (n: number) => string
  className?: string
}

const round = (n: number): string => String(Math.round(n))

/** Number that counts from its previous value (0 on first mount) to the new one. */
export function CountUp({ value, format = round, className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const prev = useRef(0)
  const reduce = useReducedMotion()
  const fmt = useRef(format)
  useLayoutEffect(() => {
    fmt.current = format
  })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const from = prev.current
    prev.current = value
    if (!CAN_ANIMATE || reduce || from === value) {
      el.textContent = fmt.current(value)
      return
    }
    el.textContent = fmt.current(from)
    const controls = animate(from, value, {
      duration: 0.7,
      ease: EASE_OUT,
      onUpdate: (n) => {
        el.textContent = fmt.current(n)
      },
      onComplete: () => {
        el.textContent = fmt.current(value)
      },
    })
    return () => {
      controls.stop()
      el.textContent = fmt.current(value)
    }
  }, [value, reduce])

  return <span ref={ref} className={className} />
}
