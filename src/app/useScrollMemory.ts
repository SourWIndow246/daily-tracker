import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/** Stop trying to restore after this long: the screen is simply shorter than it was. */
const RESTORE_MS = 2500

/**
 * New screens open at the top; going back returns to where that screen was left. Changes to the
 * query string on the same screen (the day, a Trends view) leave the scroll position alone.
 */
export function useScrollMemory(): void {
  const { key, pathname } = useLocation()
  const type = useNavigationType()
  const saved = useRef(new Map<string, number>())
  const current = useRef({ key, pathname })

  useEffect(() => {
    // The browser's own restoring runs before the lazy screen has its height, so it lands wrong.
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    const onScroll = () => saved.current.set(current.current.key, window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useLayoutEffect(() => {
    const prev = current.current
    current.current = { key, pathname }
    if (prev.key === key) return
    if (prev.pathname === pathname) {
      saved.current.set(key, window.scrollY)
      return
    }
    const target = type === 'POP' ? (saved.current.get(key) ?? 0) : 0
    if (window.scrollY !== 0) window.scrollTo(0, 0)
    if (target === 0) return

    // The screen fills in as its data loads: keep trying until it is tall enough, or the user acts.
    let frame = 0
    const started = performance.now()
    const stop = () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointerdown', stop)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('keydown', stop)
    }
    const step = () => {
      window.scrollTo(0, target)
      if (Math.abs(window.scrollY - target) < 2 || performance.now() - started > RESTORE_MS) stop()
      else frame = requestAnimationFrame(step)
    }
    window.addEventListener('pointerdown', stop)
    window.addEventListener('wheel', stop, { passive: true })
    window.addEventListener('keydown', stop)
    step()
    return stop
  }, [key, pathname, type])
}
