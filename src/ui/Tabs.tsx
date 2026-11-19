import type { ComponentProps } from 'react'
import * as RadixTabs from '@radix-ui/react-tabs'
import { cn } from './cn'

export const Tabs = RadixTabs.Root

export function TabsList({ className, ...rest }: ComponentProps<typeof RadixTabs.List>) {
  return (
    <RadixTabs.List
      className={cn('flex gap-1 rounded-md border border-line bg-surface-2 p-1', className)}
      {...rest}
    />
  )
}

export function TabsTrigger({ className, ...rest }: ComponentProps<typeof RadixTabs.Trigger>) {
  return (
    <RadixTabs.Trigger
      className={cn(
        'min-h-11 flex-1 rounded-sm px-3 text-sm font-medium text-ink-muted transition-colors',
        'data-[state=active]:bg-surface data-[state=active]:text-ink',
        className,
      )}
      {...rest}
    />
  )
}

export function TabsContent({ className, ...rest }: ComponentProps<typeof RadixTabs.Content>) {
  return <RadixTabs.Content className={cn('mt-4', className)} {...rest} />
}
