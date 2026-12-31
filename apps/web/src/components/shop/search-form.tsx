import { cn } from '@/lib/utils';

/** Plain GET form, so search works even before the page's JavaScript has loaded. */
export function SearchForm({
  label,
  placeholder,
  defaultValue,
  className,
}: {
  label: string;
  placeholder: string;
  defaultValue?: string;
  className?: string;
}) {
  return (
    <form action="/shop" role="search" className={cn('flex w-full', className)}>
      <input
        key={defaultValue}
        type="search"
        name="q"
        defaultValue={defaultValue}
        aria-label={label}
        placeholder={placeholder}
        maxLength={100}
        className="min-h-11 w-full min-w-0 rounded-l-md border border-r-0 border-border bg-surface px-3 text-text placeholder:text-text-muted"
      />
      <button
        className="rounded-r-md bg-accent px-4 font-semibold text-on-accent"
        aria-label={label}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-4-4" strokeLinecap="round" />
        </svg>
      </button>
    </form>
  );
}
