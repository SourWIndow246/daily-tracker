import { useId } from 'react'
import { celestialPosition, type SkyPalette } from './sky'

/** Artwork box: 600 x 240 user units, drawn to sit at the right of the island. */
export const SCENE_W = 600
export const SCENE_H = 240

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

export interface SkySceneProps {
  palette: SkyPalette
  date: Date
  className?: string
}

/**
 * Original layered landscape: stars, sun or moon on an arc, drifting clouds, four ridges and pines.
 * Purely decorative, so it is hidden from assistive tech. Ambient motion is CSS (see globals.css)
 * and only ever touches opacity or transform on a handful of groups.
 */
export function SkyScene({ palette: p, date, className }: SkySceneProps) {
  const uid = useId().replace(/:/g, '')
  const c = celestialPosition(date)
  const cx = c.x * SCENE_W
  const cy = c.y * SCENE_H
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
      preserveAspectRatio="xMaxYMax slice"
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

      <circle cx={cx} cy={cy} r={c.body === 'sun' ? 54 : 44} fill={`url(#${uid}-halo)`} />
      {c.body === 'sun' ? (
        <circle cx={cx} cy={cy} r={14} fill={p.body} />
      ) : (
        <g>
          <circle cx={cx} cy={cy} r={13} fill={p.body} />
          <circle cx={cx - 4} cy={cy - 3} r={2.6} fill="#c9c8b4" opacity={0.55} />
          <circle cx={cx + 4} cy={cy + 4} r={1.8} fill="#c9c8b4" opacity={0.5} />
          <circle cx={cx + 3} cy={cy - 6} r={1.3} fill="#c9c8b4" opacity={0.45} />
        </g>
      )}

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

      <path
        fill={p.ridge1}
        d="M0 140L70 112L120 132L190 92L260 136L330 108L400 138L470 98L540 132L600 112V240H0Z"
      />
      <path fill={p.tree} opacity={0.55} d={FAR_TREE_PATH} />
      <path
        fill={p.ridge2}
        d="M0 150C70 128 120 118 190 138S310 112 380 132S520 108 600 126V240H0Z"
      />
      <path
        fill={p.ridge3}
        d="M0 178C80 154 150 150 230 168S360 146 440 160S560 150 600 158V240H0Z"
      />
      <path fill={p.tree} d={TREE_PATH} />
      <path
        fill={p.ridge4}
        d="M0 206C90 190 170 188 260 200S420 182 500 194S580 190 600 192V240H0Z"
      />
    </svg>
  )
}
