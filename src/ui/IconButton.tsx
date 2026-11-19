import type { ComponentProps } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from './cn'
import type { ButtonVariant } from './Button'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink hover:brightness-110',
  secondary: 'bg-surface-2 text-ink border border-line hover:bg-line',
  ghost: 'text-ink-muted hover:bg-surface-2 hover:text-ink',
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
        'inline-flex size-11 shrink-0 items-center justify-center rounded-md transition-colors',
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
