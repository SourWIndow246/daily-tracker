import type { CSSProperties } from 'react'
import { paletteAt } from '@/features/today/sky'
import { SkyScene } from '@/features/today/SkyScene'
import { useMinuteClock } from '@/features/today/useMinuteClock'
import { cn } from '@/ui/cn'

/** The same hills and hour as on Today, at the foot of the sidebar, so the sky is on every screen. */
export function SidebarLand({ shown }: { shown: boolean }) {
  const { now, hidden } = useMinuteClock()
  const p = paletteAt(now)
  return (
    <div
      aria-hidden="true"
      data-paused={hidden}
      style={
        {
          '--night': p.starOpacity,
          backgroundImage: `linear-gradient(180deg, ${p.skyTop}, ${p.skyBottom})`,
        } as CSSProperties
      }
      className={cn(
        'pointer-events-none absolute inset-x-2 bottom-2 -z-10 h-40 overflow-hidden rounded-[20px] transition-opacity duration-700 [@media(max-height:820px)]:hidden',
        !shown && 'opacity-0',
      )}
    >
      <SkyScene palette={p} date={now} className="absolute inset-0 size-full" />
      <div className="date-island-dim absolute inset-0" />
    </div>
  )
}
