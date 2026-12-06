import { cn } from '@/lib/utils';

/** Success / error line under a form. */
export function Notice({ kind, children }: { kind: 'ok' | 'error'; children: React.ReactNode }) {
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={cn('text-sm font-semibold', kind === 'error' ? 'text-danger' : 'text-success')}
    >
      {children}
    </p>
  );
}
