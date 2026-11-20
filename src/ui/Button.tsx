import type { ComponentProps } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from './cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink shadow-1 hover:brightness-110 active:shadow-inset',
  secondary: 'bg-surface-2 text-ink border border-line shadow-1 hover:bg-line active:shadow-inset',
  ghost: 'text-ink hover:bg-surface-2 active:bg-line',
  danger: 'bg-danger text-accent-ink shadow-1 hover:brightness-110 active:shadow-inset',
}

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  block?: boolean
  /** Shows a spinner in place of the label (width is kept), sets aria-busy and ignores presses. */
  loading?: boolean
}

/** Text button. 44px minimum tap target; defaults to type="button". */
export function Button({
  variant = 'primary',
  block,
  loading,
  className,
  type = 'button',
  children,
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      aria-busy={loading || undefined}
      onClick={loading ? undefined : onClick}
      className={cn(
        'relative inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium',
        'transition-[color,background-color,border-color,box-shadow,filter,scale] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none',
        variants[variant],
        block && 'w-full',
        loading && 'pointer-events-none',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <>
          <span className="invisible inline-flex items-center justify-center gap-2">
            {children}
          </span>
          <Loader2
            aria-hidden="true"
            data-testid="button-spinner"
            className="absolute size-4 animate-spin motion-reduce:animate-none"
          />
        </>
      ) : (
        children
      )}
    </button>
  )
}
