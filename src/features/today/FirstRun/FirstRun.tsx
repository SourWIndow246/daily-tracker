import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react'
import { useNavigate } from 'react-router'
import { success } from '@/core/haptics'
import { setSettings } from '@/core/settings'
import { CAN_ANIMATE, EASE_EXPO, EASE_OUT, RISE, spring } from '@/ui/motionTokens'
import { createStarterHabits } from './starterHabits'
import type { Gender } from '@/core/types'
import { GenderStep, HabitsStep, NameStep, NudgeStep } from './Steps'

const STEPS = [
  { title: 'What should we call you?', lead: 'A first name is plenty. You can skip this.' },
  { title: 'About you', lead: 'Pick one, or skip. You can change it any time in Me.' },
  {
    title: 'Pick a few things to track',
    lead: 'Tap the ones you want. You can change them later.',
  },
  { title: 'Want a nudge?', lead: 'Both are optional.' },
] as const

export interface FirstRunProps {
  initialName?: string
  onDone: () => void
}

/** Full-screen, four-step welcome: name, gender, starter habits, optional reminder and sync. */
export function FirstRun({ initialName = '', onDone }: FirstRunProps) {
  const navigate = useNavigate()
  const reduce = useReducedMotion()
  const present = useIsPresent()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [name, setName] = useState(initialName)
  const [gender, setGender] = useState<Gender | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [customs, setCustoms] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  // The very first screen staggers in once; coming back to it later uses the normal slide.
  const [intro, setIntro] = useState(true)

  useEffect(() => {
    heading.current?.focus()
  }, [step])

  const next = () => {
    setIntro(false)
    setDir(1)
    setStep((s) => Math.min(STEPS.length - 1, s + 1))
  }
  const back = () => {
    setDir(-1)
    setStep((s) => Math.max(0, s - 1))
  }
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const addCustom = (n: string) => setCustoms((c) => [...c, n])
  const dropCustom = (n: string) => setCustoms((c) => c.filter((x) => x !== n))

  async function finish(to?: string) {
    if (busy) return
    setBusy(true)
    try {
      await createStarterHabits(picked, customs)
      const trimmed = name.trim()
      await setSettings({
        onboarded: true,
        ...(trimmed ? { name: trimmed } : {}),
        ...(gender ? { gender } : {}),
      })
      success()
    } finally {
      onDone()
      if (to) void navigate(to)
    }
  }

  const slide = reduce ? 0 : 28
  const t = STEPS[step] ?? STEPS[0]
  const body =
    step === 0 ? (
      <NameStep name={name} onName={setName} onNext={next} />
    ) : step === 1 ? (
      <GenderStep gender={gender} onGender={setGender} onNext={next} />
    ) : step === 2 ? (
      <HabitsStep
        picked={picked}
        onToggle={toggle}
        customs={customs}
        onToggleCustom={dropCustom}
        onAddCustom={addCustom}
        onNext={next}
      />
    ) : (
      <NudgeStep onFinish={(to) => void finish(to)} />
    )
  const stagger = CAN_ANIMATE && step === 0 && intro
  const rise = (i: number) =>
    stagger
      ? {
          initial: { opacity: 0, y: reduce ? 0 : RISE },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.4, ease: EASE_EXPO, delay: 0.1 + i * 0.06 },
        }
      : {}
  const content = (
    <>
      <motion.h1
        ref={heading}
        tabIndex={-1}
        className="text-3xl leading-tight outline-none"
        {...rise(0)}
      >
        {t.title}
      </motion.h1>
      <motion.p className="mt-1 mb-6 text-ink-muted" {...rise(1)}>
        {t.lead}
      </motion.p>
      <motion.div {...rise(2)}>{body}</motion.div>
    </>
  )

  // Rendered into <body>: as a full-screen overlay it must not live inside the animated page
  // container, where a transform/animation would trap it below the header and tab bar.
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Daily Tracker"
      className="fixed inset-0 z-50 overflow-y-auto bg-bg"
      // While it fades out it covers Today and swallows taps; inert stops keys and a second finish.
      inert={!present}
      exit={
        CAN_ANIMATE
          ? { opacity: 0, scale: reduce ? 1 : 1.02, transition: { duration: 0.3, ease: EASE_OUT } }
          : undefined
      }
    >
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex h-11 items-center justify-between">
          {step > 0 ? (
            <button
              type="button"
              onClick={back}
              className="-ml-2 min-h-11 rounded-md px-2 text-sm text-ink-muted hover:text-ink"
            >
              Back
            </button>
          ) : (
            <span className="w-10" />
          )}
          <div
            role="group"
            aria-label={`Step ${step + 1} of ${STEPS.length}`}
            className="flex gap-2"
          >
            {STEPS.map((_, i) => (
              <span key={i} aria-hidden="true" className="relative size-2 rounded-full bg-line">
                {i === step && (
                  <motion.span
                    layoutId="first-run-dot"
                    className="absolute -inset-x-1 inset-y-0 rounded-full bg-accent"
                    transition={reduce ? { duration: 0 } : spring.snappy}
                  />
                )}
              </span>
            ))}
          </div>
          <span className="w-10" />
        </div>
        <div className="flex flex-1 flex-col justify-center py-8">
          {CAN_ANIMATE ? (
            <AnimatePresence mode="wait" initial={false} custom={dir}>
              <motion.div
                key={step}
                custom={dir}
                variants={{
                  enter: (d: number) => ({ opacity: 0, x: d * slide }),
                  center: { opacity: 1, x: 0 },
                  exit: (d: number) => ({ opacity: 0, x: -d * slide }),
                }}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.22, ease: EASE_OUT }}
              >
                {content}
              </motion.div>
            </AnimatePresence>
          ) : (
            <div>{content}</div>
          )}
        </div>
      </div>
    </motion.div>,
    document.body,
  )
}
