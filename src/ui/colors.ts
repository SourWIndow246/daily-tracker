import type { CategoryColor } from '@/core/types'

/** CSS variable reference for a category colour, for SVG fills and inline styles. */
export const catVar = (c: CategoryColor): string => `var(--cat-${c})`

// Static class maps so Tailwind can see every class name.
export const catBg: Record<CategoryColor, string> = {
  teal: 'bg-cat-teal',
  amber: 'bg-cat-amber',
  rose: 'bg-cat-rose',
  sky: 'bg-cat-sky',
  lime: 'bg-cat-lime',
  violet: 'bg-cat-violet',
  slate: 'bg-cat-slate',
  orange: 'bg-cat-orange',
  emerald: 'bg-cat-emerald',
  cyan: 'bg-cat-cyan',
  indigo: 'bg-cat-indigo',
  fuchsia: 'bg-cat-fuchsia',
  pink: 'bg-cat-pink',
  red: 'bg-cat-red',
  yellow: 'bg-cat-yellow',
  stone: 'bg-cat-stone',
}

export const catText: Record<CategoryColor, string> = {
  teal: 'text-cat-teal',
  amber: 'text-cat-amber',
  rose: 'text-cat-rose',
  sky: 'text-cat-sky',
  lime: 'text-cat-lime',
  violet: 'text-cat-violet',
  slate: 'text-cat-slate',
  orange: 'text-cat-orange',
  emerald: 'text-cat-emerald',
  cyan: 'text-cat-cyan',
  indigo: 'text-cat-indigo',
  fuchsia: 'text-cat-fuchsia',
  pink: 'text-cat-pink',
  red: 'text-cat-red',
  yellow: 'text-cat-yellow',
  stone: 'text-cat-stone',
}

export const CATEGORY_COLORS: readonly CategoryColor[] = [
  'teal',
  'amber',
  'rose',
  'sky',
  'lime',
  'violet',
  'slate',
  'orange',
]

/**
 * Colours offered when making a habit: the original palette first, then the extra hues.
 * `CATEGORY_COLORS` stays the base eight (money categories hash into it, so growing it would
 * reshuffle their colours).
 */
export const HABIT_COLORS: readonly CategoryColor[] = [
  ...CATEGORY_COLORS,
  'emerald',
  'cyan',
  'indigo',
  'fuchsia',
  'pink',
  'red',
  'yellow',
  'stone',
]
