import { cn } from '@/lib/utils';

/** Progress line: every step up to `at` is done. */
export function Steps({
  steps,
  at,
}: {
  steps: readonly { key: string; label: string; time?: string }[];
  at: number;
}) {
  return (
    <ol className="grid auto-cols-fr grid-flow-col text-center text-xs sm:text-sm">
      {steps.map((s, i) => (
        <li key={s.key} className="relative flex flex-col items-center gap-1">
          {i > 0 && (
            <span
              aria-hidden
              className={cn(
                'absolute top-3 right-1/2 h-1 w-full',
                i <= at ? 'bg-success' : 'bg-border',
              )}
            />
          )}
          <span
            aria-hidden
            className={cn(
              'relative z-1 flex size-7 items-center justify-center rounded-full font-bold text-surface',
              i <= at ? 'bg-success' : 'bg-border',
            )}
          >
            {i <= at ? '✓' : ''}
          </span>
          <span className={i <= at ? 'font-semibold' : 'text-text-muted'}>{s.label}</span>
          {s.time && (
            <span className="text-text-muted">
              {new Intl.DateTimeFormat('en-IN', {
                timeZone: 'Asia/Kolkata',
                hour: 'numeric',
                minute: '2-digit',
              }).format(new Date(s.time))}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
