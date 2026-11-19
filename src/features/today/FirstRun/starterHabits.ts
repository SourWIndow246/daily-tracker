import { create } from '@/core/repo'
import type { CategoryColor } from '@/core/types'

export interface StarterHabit {
  id: string
  name: string
  icon: string
  color: CategoryColor
}

/** One-tap starting points. Icons and colours come from the habit form's own palettes. */
export const STARTER_HABITS: readonly StarterHabit[] = [
  { id: 'water', name: 'Drink water', icon: 'Droplets', color: 'sky' },
  { id: 'walk', name: 'Walk', icon: 'Footprints', color: 'lime' },
  { id: 'read', name: 'Read', icon: 'BookOpen', color: 'violet' },
  { id: 'sleep', name: 'Sleep by 11', icon: 'Moon', color: 'slate' },
  { id: 'meditate', name: 'Meditate', icon: 'Brain', color: 'teal' },
  { id: 'stretch', name: 'Stretch', icon: 'Leaf', color: 'amber' },
]

type NewStarter = Omit<StarterHabit, 'id'>

/** Creates daily habits, in order: the chosen presets, then the user's own names. */
export async function createStarterHabits(
  presetIds: readonly string[],
  customNames: readonly string[],
): Promise<number> {
  const chosen: NewStarter[] = [
    ...STARTER_HABITS.filter((h) => presetIds.includes(h.id)),
    ...customNames.map((name): NewStarter => ({ name, icon: 'Target', color: 'teal' })),
  ]
  let order = 0
  for (const h of chosen) {
    await create('habits', {
      name: h.name,
      icon: h.icon,
      color: h.color,
      schedule: { kind: 'daily' },
      archived: false,
      order: order++,
    })
  }
  return chosen.length
}
