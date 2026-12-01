import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export interface ProgressProps extends Omit<HTMLAttributes<HTMLDivElement>, 'role'> {
  /** Completed steps. Clamped to 0..max. */
  value: number
  /** Total steps; at least 1. */
  max: number
}

/** A hairline determinate progress track: action fill on an ink-200 track. */
export function Progress({ value, max, className, ...props }: ProgressProps) {
  const total = Math.max(1, max)
  const current = Math.min(Math.max(0, value), total)
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={current}
      className={cn('h-[3px] w-full overflow-hidden bg-ink-200', className)}
      {...props}
    >
      <div
        className="h-full bg-action transition-[width] duration-500 ease-out motion-reduce:transition-none"
        style={{ width: `${(current / total) * 100}%` }}
      />
    </div>
  )
}
