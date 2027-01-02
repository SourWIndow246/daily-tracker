import { Cloud, CloudLightning, CloudRain, Sparkles, Sun } from 'lucide-react'
import { MOOD_LABELS } from './constants'

const WEATHER = [CloudLightning, CloudRain, Cloud, Sun, Sparkles] as const

/** A 1-5 mood as the weather, with its name under it. The option itself carries the spoken name. */
export function MoodFace({ value }: { value: number }) {
  const Icon = WEATHER[value - 1] ?? Cloud
  return (
    <span aria-hidden="true" className="flex flex-col items-center gap-1.5 py-2">
      <Icon strokeWidth={1.5} className="size-7" />
      <span className="text-xs font-medium">{MOOD_LABELS[value - 1]}</span>
    </span>
  )
}
