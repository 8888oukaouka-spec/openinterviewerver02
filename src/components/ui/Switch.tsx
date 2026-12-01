import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'role' | 'onChange' | 'children'> {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  /** Visible label, read as the switch's name. */
  children: ReactNode
}

/**
 * An on/off toggle: label beside a pill track. On is an action-teal track
 * with the knob at the end; off is an ink-300 track with an outlined knob.
 * The whole row is the hit target (44px tall).
 */
export function Switch({ checked, onCheckedChange, children, className, disabled, ...props }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'group inline-flex min-h-11 items-center gap-2.5 rounded-sm font-sans text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'text-ink-900' : 'text-ink-500',
        className
      )}
      {...props}
    >
      <span>{children}</span>
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
          checked ? 'bg-action' : 'bg-ink-300 group-hover:bg-ink-500/50'
        )}
      >
        <span
          className={cn(
            'inline-block size-5 rounded-full shadow-sm transition-transform duration-200 motion-reduce:transition-none',
            checked ? 'translate-x-[22px] bg-paper-1' : 'translate-x-0.5 bg-paper-pop ring-1 ring-ink-500/40'
          )}
        />
      </span>
    </button>
  )
}
