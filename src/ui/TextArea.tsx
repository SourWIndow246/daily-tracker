import type { ComponentProps } from 'react'
import { cn } from './cn'
import { inputClass } from './TextInput'

export function TextArea({ className, rows = 4, ...rest }: ComponentProps<'textarea'>) {
  return (
    <textarea rows={rows} className={cn(inputClass, 'py-2 leading-relaxed', className)} {...rest} />
  )
}
