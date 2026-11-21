import type { ReactNode } from 'react'
import { cn } from '@/ui/cn'

function Item({ swatch, children }: { swatch: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      <span aria-hidden="true" className="flex w-8 shrink-0 justify-center">
        {swatch}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  )
}

const box = 'flex h-6 w-7 items-center justify-center rounded-md border-2'

/** Key for the calendar. Each mark differs in shape, not only colour. */
export function CycleLegend() {
  return (
    <ul aria-label="Calendar key" className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
      <Item
        swatch={
          <span className={cn(box, 'gap-0.5 border-transparent bg-cat-rose/25')}>
            <span className="size-1.5 rounded-full bg-cat-rose" />
            <span className="size-1.5 rounded-full bg-cat-rose" />
          </span>
        }
      >
        Logged period day. More dots mean a heavier flow (1 spotting, 4 heavy).
      </Item>
      <Item swatch={<span className={cn(box, 'border-dashed border-cat-pink')} />}>
        Predicted period (dashed outline)
      </Item>
      <Item
        swatch={<span className={cn(box, 'border-transparent border-b-4 border-b-cat-violet')} />}
      >
        Estimated fertile window (bar underneath)
      </Item>
      <Item swatch={<span className={cn(box, 'border-transparent ring-2 ring-accent')} />}>
        Today (ring)
      </Item>
    </ul>
  )
}
