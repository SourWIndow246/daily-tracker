import type { ComponentProps } from 'react'
import { cn } from './cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-accent-ink shadow-1 hover:brightness-110 hover:shadow-2 hover:-translate-y-px active:translate-y-0 active:shadow-inset',
  secondary:
    'bg-surface-2 text-ink border border-line shadow-1 hover:bg-line hover:shadow-2 hover:-translate-y-px active:translate-y-0 active:shadow-inset',
  ghost: 'text-ink hover:bg-surface-2 active:bg-line',
  danger:
    'bg-danger text-accent-ink shadow-1 hover:brightness-110 hover:shadow-2 hover:-translate-y-px active:translate-y-0 active:shadow-inset',
}

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  block?: boolean
}

/** Text button. 44px minimum tap target; defaults to type="button". */
export function Button({
  variant = 'primary',
  block,
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium',
        'transition-[background-color,box-shadow,translate,scale,filter] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0',
        variants[variant],
        block && 'w-full',
        className,
      )}
      {...rest}
    />
  )
}
