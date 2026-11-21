import { ArrowDown, ArrowUp } from 'lucide-react'
import * as haptics from '@/core/haptics'
import { DEFAULT_TODAY_CARDS, setSettings } from '@/core/settings'
import type { TodayCards } from '@/core/types'
import { Button } from '@/ui/Button'
import { IconButton } from '@/ui/IconButton'
import { Sheet } from '@/ui/Sheet'
import { Toggle } from '@/ui/Toggle'
import { moveCard, orderCards, widgetLabel } from './today.logic'

export interface EditTodayProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Every card that can show for this person (after each card's own `when` rule), in registry order. */
  widgets: readonly { id: string }[]
  cards: TodayCards
}

/** Apple Health style "Edit": show or hide each Today card and move it up or down. Saved at once. */
export function EditTodaySheet({ open, onOpenChange, widgets, cards }: EditTodayProps) {
  const ordered = orderCards(widgets, cards.order).map((w) => w.id)
  const save = (next: TodayCards) => void setSettings({ todayCards: next })
  const move = (id: string, dir: -1 | 1) => {
    haptics.tap()
    save({ order: moveCard(ordered, id, dir), hidden: cards.hidden })
  }
  const setShown = (id: string, shown: boolean) => {
    haptics.tap()
    save({
      order: ordered,
      hidden: shown ? cards.hidden.filter((h) => h !== id) : [...cards.hidden, id],
    })
  }
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Edit Today"
      description="Choose which cards show on Today and in what order. Hidden cards stay available from the + button."
    >
      <ul className="flex flex-col">
        {ordered.map((id, i) => {
          const label = widgetLabel(id)
          return (
            <li
              key={id}
              className="flex items-center gap-1 border-b border-line py-0.5 last:border-b-0"
            >
              <Toggle
                className="min-w-0 flex-1"
                label={label}
                pressed={!cards.hidden.includes(id)}
                onPressedChange={(shown) => setShown(id, shown)}
              />
              <IconButton
                icon={ArrowUp}
                label={`Move ${label} up`}
                disabled={i === 0}
                onClick={() => move(id, -1)}
              />
              <IconButton
                icon={ArrowDown}
                label={`Move ${label} down`}
                disabled={i === ordered.length - 1}
                onClick={() => move(id, 1)}
              />
            </li>
          )
        })}
      </ul>
      <Button
        variant="ghost"
        block
        className="mt-3"
        onClick={() => void setSettings({ todayCards: DEFAULT_TODAY_CARDS })}
      >
        Reset to default
      </Button>
    </Sheet>
  )
}
