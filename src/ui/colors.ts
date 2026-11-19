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
