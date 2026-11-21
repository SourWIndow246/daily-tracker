/**
 * SVG pieces the island scene draws for the weather. All decorative (the parent svg is aria-hidden)
 * and cheap: a few dozen elements, moved only with CSS transforms and opacity (see globals.css).
 * Positions are fixed tables, so renders are deterministic. With `still` set (reduced motion) the
 * same drops are scattered over the sky instead of falling.
 */
import type { SkyPalette } from '../sky'
import type { WeatherKind } from './weather.logic'

/** Drops fall over the right part of the artwork, the part the text scrim leaves clear. */
const X0 = 300
const X1 = 610
const SCENE_H = 240

/** Small deterministic pseudo-random sequence (so the drops never jump between renders). */
function seq(n: number, seed: number): number[] {
  let s = seed
  return Array.from({ length: n }, () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  })
}

interface Drop {
  x: number
  /** Resting y for the still version. */
  y: number
  delay: number
  dur: number
  size: number
}

function drops(n: number, seed: number, durMin: number, durMax: number): Drop[] {
  const r = seq(n * 5, seed)
  return Array.from({ length: n }, (_, i) => {
    const dur = durMin + (r[i * 5 + 2] ?? 0) * (durMax - durMin)
    return {
      x: X0 + (r[i * 5] ?? 0) * (X1 - X0),
      y: 6 + (r[i * 5 + 1] ?? 0) * (SCENE_H - 30),
      delay: -(r[i * 5 + 3] ?? 0) * dur,
      dur,
      size: 0.8 + (r[i * 5 + 4] ?? 0) * 0.9,
    }
  })
}

const RAIN = drops(24, 11, 0.7, 1.05)
const DRIZZLE = drops(14, 29, 1.5, 2.3)
const SNOW = drops(20, 47, 7, 11.5)
const STORM_RAIN = drops(28, 83, 0.55, 0.85)

function Cloud({
  x,
  y,
  s,
  className,
  delay,
}: {
  x: number
  y: number
  s: number
  className?: string
  delay?: string
}) {
  return (
    <g className={className} style={delay ? { animationDelay: delay } : undefined}>
      <rect x={x} y={y} width={64 * s} height={9 * s} rx={4.5 * s} />
      <rect x={x + 12 * s} y={y - 7 * s} width={30 * s} height={11 * s} rx={5.5 * s} />
      <rect x={x + 34 * s} y={y - 4 * s} width={22 * s} height={9 * s} rx={4.5 * s} />
    </g>
  )
}

/** [x, y, scale, drift delay] */
const CLOUDS: Partial<Record<WeatherKind, [number, number, number, string][]>> = {
  'partly-cloudy': [
    [320, 46, 1.3, '-20s'],
    [430, 80, 1.1, '-70s'],
    [520, 44, 1.4, '-110s'],
  ],
  cloudy: [
    [290, 36, 1.7, '-10s'],
    [380, 64, 1.6, '-60s'],
    [470, 30, 1.8, '-100s'],
    [540, 74, 1.5, '-30s'],
    [330, 98, 1.4, '-80s'],
    [500, 104, 1.6, '-120s'],
  ],
  drizzle: [
    [300, 30, 1.8, '-15s'],
    [400, 58, 1.7, '-65s'],
    [490, 26, 1.9, '-105s'],
    [550, 70, 1.5, '-40s'],
    [340, 92, 1.5, '-85s'],
  ],
  rain: [
    [290, 26, 1.9, '-12s'],
    [390, 52, 1.8, '-62s'],
    [480, 20, 2, '-102s'],
    [550, 64, 1.6, '-32s'],
    [330, 86, 1.6, '-82s'],
    [510, 92, 1.7, '-122s'],
  ],
  snow: [
    [300, 34, 1.7, '-18s'],
    [400, 60, 1.6, '-68s'],
    [490, 28, 1.8, '-108s'],
    [550, 70, 1.4, '-38s'],
  ],
  thunder: [
    [280, 20, 2.1, '-8s'],
    [380, 46, 2, '-58s'],
    [470, 14, 2.2, '-98s'],
    [550, 56, 1.8, '-28s'],
    [320, 78, 1.8, '-78s'],
    [500, 84, 1.9, '-118s'],
  ],
}

/** Extra clouds for the weather, behind the hills. */
export function WeatherClouds({ kind, palette: p }: { kind: WeatherKind; palette: SkyPalette }) {
  const list = CLOUDS[kind]
  if (!list) return null
  return (
    <g fill={p.cloud} opacity={Math.min(1, p.cloudOpacity)} data-weather-layer="clouds">
      {list.map(([x, y, s, delay], i) => (
        <Cloud
          key={x}
          x={x}
          y={y}
          s={s}
          delay={delay}
          className={i % 2 === 0 ? 'island-anim island-drift-a' : 'island-anim island-drift-b'}
        />
      ))}
    </g>
  )
}

/** Low mist bands that hide the foot of the hills. In front of the middle ridges, behind the nearest. */
export function WeatherFog({ palette: p }: { palette: SkyPalette }) {
  return (
    <g fill={p.cloud} data-weather-layer="fog">
      <rect
        className="island-anim island-drift-a"
        x={-60}
        y={104}
        width={720}
        height={30}
        rx={15}
        opacity={0.42}
      />
      <rect
        className="island-anim island-drift-b"
        x={-60}
        y={140}
        width={720}
        height={34}
        rx={17}
        opacity={0.5}
      />
      <rect
        className="island-anim island-drift-a"
        x={-60}
        y={172}
        width={720}
        height={30}
        rx={15}
        opacity={0.38}
        style={{ animationDelay: '-60s' }}
      />
    </g>
  )
}

function Rain({
  list,
  still,
  len,
  opacity,
  cls,
  width,
}: {
  list: Drop[]
  still: boolean
  len: number
  opacity: number
  cls: string
  width: number
}) {
  return (
    <g stroke="#d6e6f5" strokeLinecap="round" strokeWidth={width} opacity={opacity}>
      {list.map((d, i) => (
        <line
          key={i}
          x1={d.x}
          y1={still ? d.y : -len}
          x2={d.x - len * 0.22}
          y2={still ? d.y + len : 0}
          className={still ? undefined : `island-anim ${cls}`}
          style={
            still
              ? undefined
              : {
                  animationDelay: `${d.delay.toFixed(2)}s`,
                  animationDuration: `${d.dur.toFixed(2)}s`,
                }
          }
        />
      ))}
    </g>
  )
}

function Snowfall({ still }: { still: boolean }) {
  return (
    <g fill="#ffffff" opacity={0.9}>
      {SNOW.map((d, i) => (
        <circle
          key={i}
          cx={d.x}
          cy={still ? d.y : -4}
          r={d.size + 0.5}
          className={still ? undefined : 'island-anim island-snow'}
          style={
            still
              ? undefined
              : {
                  animationDelay: `${d.delay.toFixed(2)}s`,
                  animationDuration: `${d.dur.toFixed(2)}s`,
                }
          }
        />
      ))}
    </g>
  )
}

/** Things that fall in front of everything: rain, drizzle, snow and, for storms, the soft flash. */
export function WeatherFall({ kind, still }: { kind: WeatherKind; still: boolean }) {
  if (kind === 'rain') {
    return (
      <g data-weather-layer="rain">
        <Rain list={RAIN} still={still} len={13} opacity={0.6} cls="island-rain" width={1.1} />
      </g>
    )
  }
  if (kind === 'drizzle') {
    return (
      <g data-weather-layer="drizzle">
        <Rain list={DRIZZLE} still={still} len={7} opacity={0.5} cls="island-drizzle" width={0.9} />
      </g>
    )
  }
  if (kind === 'snow') {
    return (
      <g data-weather-layer="snow">
        <Snowfall still={still} />
      </g>
    )
  }
  if (kind === 'thunder') {
    return (
      <g data-weather-layer="thunder">
        <Rain
          list={STORM_RAIN}
          still={still}
          len={15}
          opacity={0.62}
          cls="island-rain"
          width={1.2}
        />
        {/* One soft flash about every 13s, easing in and out; absent when motion is reduced. */}
        {!still && (
          <rect
            className="island-anim island-flash"
            x={-1200}
            y={-600}
            width={3000}
            height={1400}
            fill="#e6edff"
          />
        )}
      </g>
    )
  }
  return null
}
