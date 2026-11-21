import { mixHex, type SkyPalette } from '../sky'
import type { WeatherKind } from './weather.logic'

interface Look {
  /** 0..1 pull of the sky and hills towards grey. */
  grey: number
  /** 0..1 pull towards a deep slate (a heavier sky). */
  dark: number
  /** Opacity of the sun or moon behind the cloud. */
  bodyDim: number
  /** Stars left visible. */
  stars: number
  /** Cloud opacity is never below this (clear and partly cloudy keep the time-of-day value). */
  cloudMin: number
}

const LOOK: Record<WeatherKind, Look> = {
  clear: { grey: 0, dark: 0, bodyDim: 1, stars: 1, cloudMin: 0 },
  'partly-cloudy': { grey: 0.1, dark: 0.02, bodyDim: 0.9, stars: 0.8, cloudMin: 0 },
  cloudy: { grey: 0.45, dark: 0.12, bodyDim: 0.4, stars: 0.25, cloudMin: 0.75 },
  fog: { grey: 0.55, dark: 0.04, bodyDim: 0.35, stars: 0.2, cloudMin: 0.5 },
  drizzle: { grey: 0.5, dark: 0.16, bodyDim: 0.3, stars: 0.15, cloudMin: 0.8 },
  rain: { grey: 0.6, dark: 0.24, bodyDim: 0.2, stars: 0.08, cloudMin: 0.85 },
  snow: { grey: 0.4, dark: 0.08, bodyDim: 0.3, stars: 0.15, cloudMin: 0.8 },
  thunder: { grey: 0.7, dark: 0.38, bodyDim: 0.12, stars: 0.04, cloudMin: 0.9 },
}

const SLATE = '#0a0f18'

function toGrey(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16)
  const y = Math.round(0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255))
  const g = `#${y.toString(16).padStart(2, '0').repeat(3)}`
  return mixHex(hex, g, t)
}

/** Grey the colour, then darken it. */
function dim(hex: string, grey: number, dark: number): string {
  return mixHex(toGrey(hex, grey), SLATE, dark)
}

/** How visible the sun or moon is through the weather (1 = fully). */
export function bodyDim(kind: WeatherKind): number {
  return LOOK[kind].bodyDim
}

/** Kinds that draw something falling from the sky. */
export function isPrecipitation(kind: WeatherKind): boolean {
  return kind === 'drizzle' || kind === 'rain' || kind === 'snow' || kind === 'thunder'
}

/**
 * The time-of-day palette seen through the weather: sky, hills and clouds go greyer and darker, the
 * stars fade. The text scrim keeps its brightness (only a touch less colourful), so the date and
 * weather text stay readable on it exactly as in clear weather.
 */
export function applyWeather(p: SkyPalette, kind: WeatherKind): SkyPalette {
  if (kind === 'clear') return p
  const l = LOOK[kind]
  const rain = kind === 'rain' || kind === 'thunder' || kind === 'drizzle'
  const snow = kind === 'snow'
  return {
    ...p,
    skyTop: dim(p.skyTop, l.grey, l.dark),
    skyBottom: dim(p.skyBottom, l.grey, l.dark * 0.8),
    halo: dim(p.halo, l.grey, 0),
    ridge1: dim(p.ridge1, l.grey * 0.8, l.dark * 0.7),
    ridge2: dim(p.ridge2, l.grey * 0.8, l.dark * 0.6),
    ridge3: dim(p.ridge3, l.grey * 0.6, l.dark * 0.5),
    ridge4: dim(p.ridge4, l.grey * 0.5, l.dark * 0.4),
    cloud: snow
      ? toGrey(p.cloud, 0.5)
      : dim(p.cloud, l.grey + 0.2, rain ? l.dark * 1.1 : l.dark * 0.6),
    scrim: toGrey(p.scrim, l.grey * 0.4),
    cloudOpacity: Math.max(p.cloudOpacity, l.cloudMin),
    starOpacity: p.starOpacity * l.stars,
  }
}
