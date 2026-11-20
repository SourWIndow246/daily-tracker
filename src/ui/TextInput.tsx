import type { ComponentProps } from 'react'
import { cn } from './cn'

export const inputClass =
  'shadow-inset min-h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-base text-ink placeholder:text-ink-muted aria-[invalid=true]:border-danger disabled:opacity-50'

export function TextInput({ className, type = 'text', ...rest }: ComponentProps<'input'>) {
  return <input type={type} className={cn(inputClass, className)} {...rest} />
}
