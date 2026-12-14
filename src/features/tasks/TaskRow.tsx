import { Check, Pencil, Timer, Trash2 } from 'lucide-react'
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { fromKey } from '@/core/dates'
import type { Task } from '@/core/types'
import { AnimatedCheck } from '@/ui/AnimatedCheck'
import { cn } from '@/ui/cn'
import { IconButton } from '@/ui/IconButton'
import { CAN_ANIMATE, spring } from '@/ui/motionTokens'
import { formatMinutes } from '@/features/focus/focus.stats'
import { shouldCompleteSwipe, SWIPE_DISTANCE, type TaskBucket } from './logic'

const dueFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const PRIORITY: Record<number, string | undefined> = { 1: 'Low priority', 3: 'High priority' }

/** Content of one task row (the caller supplies the <li>, e.g. via AnimatedList). */
export function TaskRow({
  task,
  bucket,
  onToggle,
  onEdit,
  onDelete,
  focusMinutes = 0,
  onFocus,
}: {
  task: Task
  bucket: TaskBucket
  onToggle: (t: Task) => void
  onEdit?: (t: Task) => void
  onDelete?: (t: Task) => void
  /** Total minutes focused on this task. */
  focusMinutes?: number
  /** Start a focus session on this task, growing from the tapped button. */
  onFocus?: (t: Task, origin: { x: number; y: number }) => void
}) {
  const done = task.doneAt !== null
  const reduce = useReducedMotion()
  const x = useMotionValue(0)
  const hintOpacity = useTransform(x, [0, SWIPE_DISTANCE], [0, 1])
  // Swiping is a touch shortcut; the checkbox stays the accessible control.
  const swipe = CAN_ANIMATE && !reduce
  const meta = [
    bucket === 'overdue' && task.dueDate
      ? `Late (due ${dueFmt.format(fromKey(task.dueDate))})`
      : null,
    bucket === 'upcoming' && task.dueDate ? `Due ${dueFmt.format(fromKey(task.dueDate))}` : null,
    PRIORITY[task.priority] ?? null,
    focusMinutes > 0 ? `Focused ${formatMinutes(focusMinutes)}` : null,
  ].filter(Boolean)

  const body = (
    <label className="press flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 bg-surface px-3 py-2">
      <span className="relative flex size-7 shrink-0 items-center justify-center">
        <input
          type="checkbox"
          checked={done}
          onChange={() => onToggle(task)}
          className="peer absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
        />
        <span
          aria-hidden="true"
          className={cn(
            'flex size-7 items-center justify-center rounded-full border-2 transition-[background-color,border-color] duration-200',
            'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent',
            done ? 'border-accent bg-accent text-accent-ink' : 'border-ink-muted bg-surface',
          )}
        >
          {done && <AnimatedCheck className="size-4" strokeWidth={3.5} />}
        </span>
      </span>
      <span className="min-w-0">
        <span data-done={done} className={cn('strike block break-words', done && 'text-ink-muted')}>
          {task.title}
        </span>
        {meta.length > 0 && (
          <span
            className={cn('block text-sm', bucket === 'overdue' ? 'text-danger' : 'text-ink-muted')}
          >
            {meta.join(' · ')}
          </span>
        )}
      </span>
    </label>
  )

  return (
    <div className="relative flex items-center overflow-hidden rounded-md bg-surface">
      {swipe && (
        <motion.span
          aria-hidden="true"
          style={{ opacity: hintOpacity }}
          className="absolute inset-y-0 left-0 flex w-24 items-center pl-5 text-accent"
        >
          <Check className="size-6" />
        </motion.span>
      )}
      {swipe ? (
        <motion.div
          drag="x"
          dragDirectionLock
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={{ left: 0, right: 1 }}
          dragMomentum={false}
          style={{ x }}
          onDragEnd={(_, info) => {
            if (shouldCompleteSwipe(info.offset.x, info.velocity.x)) onToggle(task)
            void animate(x, 0, spring.snappy)
          }}
          className="flex min-w-0 flex-1 touch-pan-y"
        >
          {body}
        </motion.div>
      ) : (
        body
      )}
      {onFocus && !done && (
        <IconButton
          icon={Timer}
          label={`Focus on ${task.title}`}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            onFocus(task, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
          }}
        />
      )}
      {onEdit && (
        <IconButton icon={Pencil} label={`Edit ${task.title}`} onClick={() => onEdit(task)} />
      )}
      {onDelete && (
        <IconButton icon={Trash2} label={`Delete ${task.title}`} onClick={() => onDelete(task)} />
      )}
    </div>
  )
}
