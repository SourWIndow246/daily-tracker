import { useLayoutEffect, useRef } from 'react'
import { animate, useReducedMotion } from 'motion/react'
import { CAN_ANIMATE, EASE_OUT } from './motionTokens'

export interface CountUpProps {
  value: number
  /** Formats each frame, e.g. (n) => `${Math.round(n)}%`. Default rounds to an integer. */
  format?: (n: number) => string
  className?: string
  /** Count up from 0 when first shown. Default false: show the final value, animate only later changes. */
  animateMount?: boolean
}

const round = (n: number): string => String(Math.round(n))

/** Number that shows its value at once, then counts from the old value to the new one on change. */
export function CountUp({ value, format = round, className, animateMount = false }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const prev = useRef(animateMount ? 0 : value)
  const mounted = useRef(false)
  const reduce = useReducedMotion()
  const fmt = useRef(format)
  useLayoutEffect(() => {
    fmt.current = format
  })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const from = prev.current
    const mounting = !mounted.current
    mounted.current = true
    prev.current = value
    if (!CAN_ANIMATE || reduce || from === value) {
      el.textContent = fmt.current(value)
      return
    }
    el.textContent = fmt.current(from)
    const controls = animate(from, value, {
      duration: mounting ? 0.7 : 0.4,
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
