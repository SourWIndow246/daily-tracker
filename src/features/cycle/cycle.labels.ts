import type { CycleSymptom, FlowLevel } from '@/core/types'

export const FLOW_LABEL: Record<FlowLevel, string> = {
  spotting: 'Spotting',
  light: 'Light',
  medium: 'Medium',
  heavy: 'Heavy',
}

/** How many dots a day shows on the calendar, so flow is readable without colour. */
export const FLOW_DOTS: Record<FlowLevel, number> = { spotting: 1, light: 2, medium: 3, heavy: 4 }

/** "medium flow", but "spotting" (spotting flow reads oddly). */
export const flowPhrase = (f: FlowLevel): string => (f === 'spotting' ? 'spotting' : `${f} flow`)

export const SYMPTOM_LABEL: Record<CycleSymptom, string> = {
  cramps: 'Cramps',
  headache: 'Headache',
  bloating: 'Bloating',
  mood_swings: 'Mood swings',
  tender_breasts: 'Tender breasts',
  acne: 'Acne',
  tired: 'Tired',
}

export const DISCLAIMER =
  'Predictions are estimates from your own logs, not medical advice, and not for contraception.'
