import { useCallback, useEffect, useState } from 'react'

const between = (min: number, max: number) => min + Math.random() * (max - min)

/** How long a bird fly-past element stays mounted (its CSS animation is 9s). */
const BIRD_MS = 9500

/**
 * Rare, calm ambient events for the island: a shooting star every 15-40s at night, a pair of birds
 * every 45-120s by day. Each is a counter bumped on a timer (so a re-render every so often, never
 * per frame); the motion itself is CSS. Nothing is scheduled unless `enabled`.
 */
export function useIslandAmbient(enabled: boolean, night: boolean, day: boolean) {
  const [shootN, setShootN] = useState(0)
  const [birdN, setBirdN] = useState(0)
  const [birdOn, setBirdOn] = useState(false)

  const shoot = useCallback(() => setShootN((n) => n + 1), [])

  useEffect(() => {
    if (!enabled || !night) return
    let t: ReturnType<typeof setTimeout>
    const next = () => {
      t = setTimeout(
        () => {
          setShootN((n) => n + 1)
          next()
        },
        between(15_000, 40_000),
      )
    }
    next()
    return () => clearTimeout(t)
  }, [enabled, night])

  useEffect(() => {
    if (!enabled || !day) return
    let t: ReturnType<typeof setTimeout>
    let off: ReturnType<typeof setTimeout> | undefined
    const next = () => {
      t = setTimeout(
        () => {
          setBirdN((n) => n + 1)
          setBirdOn(true)
          off = setTimeout(() => setBirdOn(false), BIRD_MS)
          next()
        },
        between(45_000, 120_000),
      )
    }
    next()
    return () => {
      clearTimeout(t)
      clearTimeout(off)
      setBirdOn(false)
    }
  }, [enabled, day])

  return { shootN, birdN, birdOn, shoot }
}
