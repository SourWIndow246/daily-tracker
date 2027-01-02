import { useId } from 'react'
import { celestialPosition, type SkyPalette } from './sky'
import { bodyDim } from './weather/skyWeather'
import type { WeatherKind } from './weather/weather.logic'
import { WeatherClouds, WeatherFall, WeatherFog } from './weather/WeatherLayers'

/** Artwork box: 600 x 240 user units, drawn to sit at the right of the island. */
export const SCENE_W = 600
export const SCENE_H = 240
/** How far the wide landscape goes on to the left. */
const WIDE_LEFT = 260

/** Four ridges, far to near. `left` runs smoothly into `main`; without it a flat edge covers the parallax. */
const RIDGES = [
  {
    edge: 'M-20 140H0',
    left: 'M-280 122L-210 98L-150 134L-90 104L-40 128L0 140',
    main: 'L70 112L120 132L190 92L260 136L330 108L400 138L470 98L540 132L600 112H620V240',
  },
  {
    edge: 'M-20 150H0',
    left: 'M-280 132C-210 108 -150 120 -110 146S-70 172 0 150',
    main: 'C70 128 120 118 190 138S310 112 380 132S520 108 600 126H620V240',
  },
  {
    edge: 'M-20 178H0',
    left: 'M-280 166C-220 148 -170 160 -130 182S-80 202 0 178',
    main: 'C80 154 150 150 230 168S360 146 440 160S560 150 600 158H620V240',
  },
  {
    edge: 'M-20 206H0',
    left: 'M-280 196C-210 186 -160 200 -120 212S-90 222 0 206',
    main: 'C90 190 170 188 260 200S420 182 500 194S580 190 600 192H620V240',
  },
] as const
const ridge = (i: 0 | 1 | 2 | 3, wide: boolean) =>
  wide ? `${RIDGES[i].left}${RIDGES[i].main}H-280Z` : `${RIDGES[i].edge}${RIDGES[i].main}H-20Z`

/** Little three-tier pine silhouette standing on (cx, base). */
function pine(cx: number, base: number, h: number): string {
  const hw = h * 0.24
  let d = `M${cx - 1.4} ${base}h2.8v${-h * 0.12}h${-2.8}z`
  for (let i = 0; i < 3; i++) {
    const top = base - h + i * h * 0.26
    const bottom = top + h * 0.44
    const half = hw * (0.58 + 0.21 * i)
    d += `M${cx} ${top.toFixed(1)}L${(cx + half).toFixed(1)} ${bottom.toFixed(1)}L${(cx - half).toFixed(1)} ${bottom.toFixed(1)}z`
  }
  return d
}

const TREES: [number, number][] = [
  [318, 52],
  [338, 40],
  [366, 58],
  [390, 44],
  [428, 50],
  [452, 38],
  [486, 56],
  [512, 42],
  [548, 54],
  [572, 40],
  [590, 48],
]
const TREE_PATH = TREES.map(([x, h]) => pine(x, 212, h)).join('')
const FAR_TREES: [number, number][] = [
  [262, 26],
  [276, 20],
  [404, 22],
  [470, 24],
  [530, 20],
]
const FAR_TREE_PATH = FAR_TREES.map(([x, h]) => pine(x, 176, h)).join('')

const STARS_A: [number, number, number][] = [
  [350, 24, 1.3],
  [418, 14, 1],
  [476, 40, 1.2],
  [548, 20, 1.4],
  [584, 58, 1],
]
const STARS_B: [number, number, number][] = [
  [380, 56, 1],
  [446, 24, 1.5],
  [512, 66, 1],
  [566, 40, 1.1],
]
const STARS_C: [number, number, number][] = [
  [330, 48, 1],
  [402, 34, 1.1],
  [494, 12, 1],
  [536, 52, 1.3],
]
const STARS_STATIC: [number, number, number][] = [
  [344, 76, 0.9],
  [434, 70, 0.9],
  [464, 56, 0.8],
  [592, 12, 1],
]

function Stars({
  stars,
  className,
  delay,
}: {
  stars: [number, number, number][]
  className?: string
  delay?: string
}) {
  return (
    <g className={className} style={delay ? { animationDelay: delay } : undefined}>
      {stars.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
      ))}
    </g>
  )
}

/** Where a shooting star starts, in artwork units; cycled so repeats do not look identical. */
const SHOOT_FROM: [number, number][] = [
  [470, 22],
  [540, 40],
  [420, 16],
]
const FIREFLIES: [number, number, number, number][] = [
  [334, 188, 0, 6.5],
  [404, 176, 2.2, 8],
  [470, 190, 4.1, 7],
  [540, 180, 1.3, 9],
  [574, 170, 5.2, 7.5],
]

/** One bird: a little "v" whose wings flap. */
function Bird({ x, y, delay }: { x: number; y: number; delay: string }) {
  return (
    <path
      className="island-anim island-flap"
      style={{ animationDelay: delay }}
      d={`M${x - 5} ${y}Q${x - 2.5} ${y - 3.5} ${x} ${y}Q${x + 2.5} ${y - 3.5} ${x + 5} ${y}`}
    />
  )
}

export interface SkyEffects {
  /** Bumped on each tap: restarts the sun pulse / moon wobble. */
  tapN?: number
  /** Bumped to launch a shooting star (0 = none yet). */
  shootN?: number
  birdOn?: boolean
  birdN?: number
  /** 0..1 firefly strength. */
  fireflies?: number
  /** What the sky is doing; the palette passed in should already be tinted for it. */
  weather?: WeatherKind
  /** Draw the weather as a still picture (reduced motion): drops are scattered, nothing moves. */
  still?: boolean
}

export interface SkySceneProps {
  palette: SkyPalette
  date: Date
  className?: string
  effects?: SkyEffects
  /** Carry the land on to the left, for a wide header. */
  wide?: boolean
}

/**
 * Original layered landscape: stars, sun or moon on an arc, drifting clouds, four ridges and pines.
 * Purely decorative, so it is hidden from assistive tech. Ambient motion is CSS (see globals.css)
 * and only ever touches opacity or transform on a handful of groups.
 */
export function SkyScene({
  palette: p,
  date,
  className,
  effects = {},
  wide = false,
}: SkySceneProps) {
  const {
    tapN = 0,
    shootN = 0,
    birdOn = false,
    birdN = 0,
    fireflies = 0,
    weather = 'clear',
    still = false,
  } = effects
  const dim = bodyDim(weather)
  const uid = useId().replace(/:/g, '')
  const c = celestialPosition(date)
  const shootFrom = SHOOT_FROM[shootN % SHOOT_FROM.length] ?? [470, 22]
  const cx = c.x * SCENE_W
  const cy = c.y * SCENE_H
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={
        wide ? `${-WIDE_LEFT} 0 ${WIDE_LEFT + SCENE_W} ${SCENE_H}` : `0 0 ${SCENE_W} ${SCENE_H}`
      }
      preserveAspectRatio="xMaxYMax slice"
      style={{ overflow: 'visible' }}
      className={className}
      data-phase={p.phase}
    >
      <defs>
        <radialGradient id={`${uid}-halo`}>
          <stop offset="0" stopColor={p.halo} stopOpacity="0.7" />
          <stop offset="0.45" stopColor={p.halo} stopOpacity="0.22" />
          <stop offset="1" stopColor={p.halo} stopOpacity="0" />
        </radialGradient>
      </defs>

      <g fill="#ffffff" opacity={p.starOpacity}>
        <Stars stars={STARS_STATIC} />
        <Stars stars={STARS_A} className="island-anim island-twinkle" />
        <Stars stars={STARS_B} className="island-anim island-twinkle" delay="-1.8s" />
        <Stars stars={STARS_C} className="island-anim island-twinkle" delay="-3.4s" />
      </g>

      {shootN > 0 && (
        <g transform={`translate(${shootFrom[0]} ${shootFrom[1]})`} stroke="#ffffff">
          <g key={shootN} className="island-anim island-shoot">
            <line
              x1={0}
              y1={0}
              x2={18}
              y2={-8}
              strokeWidth={1.2}
              strokeLinecap="round"
              opacity={0.8}
            />
            <circle r={1.7} fill="#ffffff" stroke="none" />
          </g>
        </g>
      )}

      <g opacity={dim} data-testid="scene-body">
        <g
          key={`halo${tapN}`}
          className={tapN > 0 && c.body === 'sun' ? 'island-anim island-pulse' : undefined}
        >
          <circle cx={cx} cy={cy} r={c.body === 'sun' ? 54 : 44} fill={`url(#${uid}-halo)`} />
          {c.body === 'sun' && <circle cx={cx} cy={cy} r={14} fill={p.body} />}
        </g>
        {c.body === 'moon' && (
          <g key={`moon${tapN}`} className={tapN > 0 ? 'island-anim island-wobble' : undefined}>
            <circle cx={cx} cy={cy} r={13} fill={p.body} />
            <circle cx={cx - 4} cy={cy - 3} r={2.6} fill="#c9c8b4" opacity={0.55} />
            <circle cx={cx + 4} cy={cy + 4} r={1.8} fill="#c9c8b4" opacity={0.5} />
            <circle cx={cx + 3} cy={cy - 6} r={1.3} fill="#c9c8b4" opacity={0.45} />
          </g>
        )}
      </g>

      <g fill={p.cloud} opacity={p.cloudOpacity}>
        <g className="island-anim island-drift-a">
          <rect x={352} y={60} width={64} height={9} rx={4.5} />
          <rect x={366} y={53} width={34} height={11} rx={5.5} />
        </g>
        <g className="island-anim island-drift-b">
          <rect x={478} y={90} width={52} height={8} rx={4} />
          <rect x={490} y={84} width={26} height={9} rx={4.5} />
        </g>
      </g>

      <WeatherClouds kind={weather} palette={p} />

      {birdOn && (
        <g key={birdN} transform="translate(0 66)" fill="none" stroke={p.tree} strokeWidth={1.1}>
          <g className="island-anim island-bird">
            <Bird x={0} y={0} delay="0s" />
            <Bird x={24} y={-9} delay="-0.15s" />
          </g>
        </g>
      )}

      {/* Ridges run 20 units past each side so the parallax shift never shows an edge. */}
      <path className="island-par island-par-1" fill={p.ridge1} d={ridge(0, wide)} />
      <path className="island-par island-par-2" fill={p.tree} opacity={0.55} d={FAR_TREE_PATH} />
      <path className="island-par island-par-2" fill={p.ridge2} d={ridge(1, wide)} />
      <path className="island-par island-par-3" fill={p.ridge3} d={ridge(2, wide)} />
      <path className="island-par island-par-3" fill={p.tree} d={TREE_PATH} />
      {fireflies > 0.02 && (
        <g fill="#ffe9a3" opacity={fireflies}>
          {FIREFLIES.map(([x, y, delay, dur]) => (
            <circle
              key={x}
              cx={x}
              cy={y}
              r={1.5}
              className="island-anim island-firefly"
              style={{ animationDelay: `${-delay}s`, animationDuration: `${dur}s` }}
            />
          ))}
        </g>
      )}
      {weather === 'fog' && <WeatherFog palette={p} />}
      <path className="island-par island-par-4" fill={p.ridge4} d={ridge(3, wide)} />
      <WeatherFall kind={weather} still={still} />
    </svg>
  )
}
