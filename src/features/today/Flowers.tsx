import type { CSSProperties } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { cn } from '@/ui/cn'
import { catVar } from '@/ui/colors'
import type { Flower } from './flower'

const around = Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3)

/** Three kinds, as in the phone app: a daisy, a tulip and a spike. Drawn around (0, 0), about 20 wide. */
function Head({ kind }: { kind: number }) {
  const petal = 'var(--petal)'
  const pale = 'color-mix(in srgb, var(--petal) 72%, white)'
  if (kind === 0)
    return (
      <>
        {around.map((a) => (
          <circle key={a} cx={7 * Math.cos(a)} cy={7 * Math.sin(a)} r={5.6} fill={petal} />
        ))}
        <circle r={4.4} className="fill-[var(--pollen)]" />
      </>
    )
  if (kind === 1)
    return (
      <>
        <ellipse rx={4.8} ry={10} transform="rotate(-24 0 9)" fill={petal} />
        <ellipse rx={4.8} ry={10} transform="rotate(24 0 9)" fill={petal} />
        <ellipse rx={4.8} ry={10.4} fill={pale} />
      </>
    )
  return (
    <>
      {around.map((a, i) => (
        <circle
          key={a}
          cx={i % 2 ? 2.8 : -2.8}
          cy={7 - i * 4.2}
          r={5 - i * 0.5}
          fill={i > 2 ? pale : petal}
        />
      ))}
    </>
  )
}

/** Flowers along the lower edge of a landscape. They sway, and spring open when their habit is done. */
export function Flowers({
  flowers,
  className,
}: {
  flowers: readonly Flower[]
  className?: string
}) {
  const reduce = useReducedMotion()
  if (flowers.length === 0) return null
  const open = flowers.filter((f) => f.open).length
  return (
    <div
      role="img"
      aria-label={`${open} of ${flowers.length} habits in bloom`}
      className={cn(
        'pointer-events-none absolute inset-x-[4%] bottom-0 flex items-end justify-around',
        className,
      )}
    >
      {flowers.map((f, i) => (
        <svg
          key={f.id}
          viewBox="-20 -72 40 72"
          aria-hidden="true"
          data-open={f.open}
          className="h-16 min-w-0 flex-1 overflow-visible lg:h-[5.5rem]"
          style={{ '--petal': `var(--bloom-${f.color}, ${catVar(f.color)})` } as CSSProperties}
        >
          <g transform={`translate(0 ${-3 - 5 * Math.abs(Math.sin(i * 2.1))})`}>
            <g className="island-anim sway" style={{ animationDelay: `${-i * 1.7}s` }}>
              <motion.g
                style={{ originX: 0.5, originY: 1 }}
                initial={false}
                animate={{ scale: f.open ? 1 : 0.5 }}
                transition={
                  reduce ? { duration: 0 } : { type: 'spring', stiffness: 60, damping: 7 }
                }
                className="fill-[var(--stem)] stroke-[var(--stem)]"
              >
                <path d="M0 0V-46" strokeWidth={2.2} strokeLinecap="round" />
                <path
                  d="M0 0C-7 -5 -6 -14 0 -20C6 -14 7 -5 0 0Z"
                  stroke="none"
                  transform="translate(0 -20) rotate(-66)"
                />
                <path
                  d="M0 0C-7 -5 -6 -14 0 -20C6 -14 7 -5 0 0Z"
                  stroke="none"
                  transform="translate(0 -28) rotate(58)"
                />
                <g transform="translate(0 -48)" stroke="none">
                  <circle r={4.6} />
                  <motion.g
                    initial={false}
                    animate={{ scale: f.open ? 1 : 0, opacity: f.open ? 1 : 0 }}
                    transition={
                      reduce
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 70, damping: 7, delay: 0.1 }
                    }
                  >
                    <Head kind={i % 3} />
                  </motion.g>
                </g>
              </motion.g>
            </g>
          </g>
        </svg>
      ))}
    </div>
  )
}
