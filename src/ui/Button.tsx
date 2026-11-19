import type { ComponentProps } from 'react'
import { cn } from './cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink hover:brightness-110',
  secondary: 'bg-surface-2 text-ink border border-line hover:bg-line',
  ghost: 'text-ink hover:bg-surface-2',
  danger: 'bg-danger text-accent-ink hover:brightness-110',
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
        'transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        block && 'w-full',
        className,
      )}
      {...rest}
    />
  )
}
