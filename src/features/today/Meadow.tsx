import type { CSSProperties, ReactNode } from 'react'
import type { Flower } from './flower'
import { Flowers } from './Flowers'
import { SkyScene } from './SkyScene'
import { paletteAt, wordsOn } from './sky'
import { useMinuteClock } from './useMinuteClock'

/** A strip of the same land as on Today, with a flower for each habit and words in the sky. */
export function Meadow({ flowers, children }: { flowers: readonly Flower[]; children: ReactNode }) {
  const { now, hidden } = useMinuteClock()
  const p = paletteAt(now)
  const light = wordsOn(p, false)
  const dark = wordsOn(p, true)
  return (
    <div
      data-paused={hidden}
      className="on-sky shadow-2 relative isolate min-h-44 overflow-hidden rounded-[28px] lg:min-h-72"
      style={
        {
          backgroundImage: `linear-gradient(180deg, ${p.skyTop}, ${p.skyBottom})`,
          '--words-light': light.words,
          '--wash-light': light.wash,
          '--words-dark': dark.words,
          '--wash-dark': dark.wash,
        } as CSSProperties
      }
    >
      <SkyScene
        palette={p}
        date={now}
        wide
        className="pointer-events-none absolute inset-0 size-full"
      />
      <div
        aria-hidden="true"
        className="date-island-dim pointer-events-none absolute inset-0"
        style={{ '--night': p.starOpacity } as CSSProperties}
      />
      <div aria-hidden="true" className="sky-wash pointer-events-none absolute inset-0" />
      <Flowers flowers={flowers} />
      <div className="sky-words relative p-5 lg:p-8">{children}</div>
    </div>
  )
}
