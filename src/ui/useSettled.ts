import { useEffect, useState, type RefObject } from 'react'

/** Content counts as settled once it has no skeletons and has stopped changing for this long... */
const QUIET_MS = 100
/** ...or after this long at most, so a chatty or slow card can never keep the rest hidden. */
const MAX_WAIT_MS = 900

/**
 * Cards fill in when their own database query resolves, a few frames apart, and every fill-in pushes
 * the ones below it down (a layout shift). Keep the container in place but transparent until this
 * turns true, so it appears once, already at its final size.
 */
export function useSettled(ref: RefObject<HTMLElement | null>): boolean {
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let quiet: number | undefined
    const done = () => setSettled(true)
    const wait = () => {
      window.clearTimeout(quiet)
      if (!el.querySelector('.skeleton')) quiet = window.setTimeout(done, QUIET_MS)
    }
    const observer = new MutationObserver(wait)
    observer.observe(el, { childList: true, subtree: true, characterData: true })
    wait()
    const max = window.setTimeout(done, MAX_WAIT_MS)
    return () => {
      observer.disconnect()
      window.clearTimeout(quiet)
      window.clearTimeout(max)
    }
  }, [ref])
  return settled
}
