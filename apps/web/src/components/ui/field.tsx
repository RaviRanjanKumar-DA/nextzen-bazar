import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Label above a form control. */
export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn('flex flex-col gap-1 text-sm font-semibold', className)}>
      {label}
      {children}
      {hint && <span className="font-normal text-text-muted">{hint}</span>}
    </label>
  );
}

export const controlClass =
  'min-h-11 w-full rounded-md border border-border bg-surface px-3 text-base font-normal text-text';
