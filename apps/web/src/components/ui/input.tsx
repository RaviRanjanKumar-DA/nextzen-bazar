import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'min-h-11 w-full rounded-md border border-border bg-surface px-3 text-base font-normal text-text placeholder:text-text-muted aria-invalid:border-danger',
        className,
      )}
      {...props}
    />
  );
}
