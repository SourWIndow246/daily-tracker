import type { ComponentProps } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from './cn'
import type { ButtonVariant } from './Button'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink shadow-1 hover:brightness-110 hover:shadow-2',
  secondary: 'bg-surface-2 text-ink border border-line shadow-1 hover:bg-line hover:shadow-2',
  ghost: 'text-ink-muted hover:bg-surface-2 hover:text-ink active:bg-line',
  danger: 'text-danger hover:bg-surface-2',
}

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children' | 'aria-label'> {
  icon: LucideIcon
  /** Required accessible name, also shown as the tooltip. */
  label: string
  variant?: ButtonVariant
}

export function IconButton({
  icon: Icon,
  label,
  variant = 'ghost',
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-md transition-[background-color,box-shadow,color,scale] duration-150 ease-(--ease-out)',
        'active:scale-95 active:shadow-inset motion-reduce:active:scale-100',
        'disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        className,
      )}
      {...rest}
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  )
}
