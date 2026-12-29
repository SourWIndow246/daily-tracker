import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
} from 'react'
import * as RadixTabs from '@radix-ui/react-tabs'
import { motion } from 'motion/react'
import { cn } from './cn'
import { spring } from './motionTokens'

const TabsCtx = createContext<{ value: string; id: string } | null>(null)

/** Radix tabs that also track the active value so the trigger indicator can slide. */
export function Tabs({
  value,
  defaultValue,
  onValueChange,
  ...rest
}: ComponentProps<typeof RadixTabs.Root>) {
  const [inner, setInner] = useState(defaultValue ?? '')
  const current = value ?? inner
  const id = useId()
  return (
    <TabsCtx.Provider value={{ value: current, id }}>
      <RadixTabs.Root
        value={current}
        onValueChange={(v) => {
          setInner(v)
          onValueChange?.(v)
        }}
        {...rest}
      />
    </TabsCtx.Provider>
  )
}

export function TabsList({
  className,
  scrollable,
  ...rest
}: ComponentProps<typeof RadixTabs.List> & {
  /** For many/long tabs: scroll sideways instead of squeezing, with an edge fade and the active tab kept in view. */
  scrollable?: boolean
}) {
  const ctx = useContext(TabsCtx)
  const ref = useRef<HTMLDivElement>(null)
  const [moreRight, setMoreRight] = useState(false)
  const active = ctx?.value

  useEffect(() => {
    const el = ref.current
    if (!scrollable || !el) return
    const update = () => setMoreRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
    update()
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      ro.disconnect()
    }
  }, [scrollable])

  useEffect(() => {
    if (!scrollable) return
    ref.current
      ?.querySelector<HTMLElement>('[role="tab"][data-state="active"]')
      ?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [scrollable, active])

  return (
    <RadixTabs.List
      ref={ref}
      data-scrollable={scrollable || undefined}
      className={cn(
        'group flex gap-1 rounded-md border border-[var(--tray-line)] bg-[var(--tray)] p-1 shadow-inset',
        scrollable &&
          'overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        scrollable &&
          moreRight &&
          '[mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)]',
        className,
      )}
      {...rest}
    />
  )
}

export function TabsTrigger({
  className,
  children,
  value,
  ...rest
}: ComponentProps<typeof RadixTabs.Trigger>) {
  const ctx = useContext(TabsCtx)
  const active = ctx?.value === value
  return (
    <RadixTabs.Trigger
      value={value}
      className={cn(
        'press relative isolate min-h-11 flex-1 rounded-sm border border-transparent px-3 text-sm font-medium text-ink-muted transition-colors duration-150',
        'data-[state=active]:text-ink',
        'group-data-[scrollable]:flex-none group-data-[scrollable]:whitespace-nowrap',
        className,
      )}
      {...rest}
    >
      {active && ctx && (
        <motion.span
          layoutId={ctx.id}
          aria-hidden="true"
          className="absolute inset-0 -z-10 rounded-sm border border-line bg-[var(--raised)] shadow-1"
          transition={spring.snappy}
        />
      )}
      {children}
    </RadixTabs.Trigger>
  )
}

export function TabsContent({ className, ...rest }: ComponentProps<typeof RadixTabs.Content>) {
  return <RadixTabs.Content className={cn('tab-panel mt-4', className)} {...rest} />
}
