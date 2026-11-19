import { createContext, useContext, useId, useState, type ComponentProps } from 'react'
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

export function TabsList({ className, ...rest }: ComponentProps<typeof RadixTabs.List>) {
  return (
    <RadixTabs.List
      className={cn(
        'flex gap-1 rounded-md border border-line bg-surface-2 p-1 shadow-inset',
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
        'press relative isolate min-h-11 flex-1 rounded-sm px-3 text-sm font-medium text-ink-muted transition-colors duration-150',
        'data-[state=active]:text-ink',
        className,
      )}
      {...rest}
    >
      {active && ctx && (
        <motion.span
          layoutId={ctx.id}
          aria-hidden="true"
          className="absolute inset-0 -z-10 rounded-sm border border-line bg-surface shadow-1"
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
