'use client';

import { Button } from './ui/button';

/** Row of buttons where one is chosen. */
export function GroupTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly (readonly [value: T, label: string])[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, label]) => (
        <Button
          key={v}
          size="sm"
          variant={v === value ? 'primary' : 'outline'}
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
