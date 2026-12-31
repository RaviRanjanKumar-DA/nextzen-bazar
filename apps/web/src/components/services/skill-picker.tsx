'use client';

import { useI18n } from '@/components/i18n-provider';
import { cityName } from '@/lib/shop-utils';

/** Tick boxes for the kinds of work someone does. */
export function SkillPicker({
  all,
  value,
  onChange,
}: {
  all: readonly { id: string; nameEn: string; nameHi: string; icon: string }[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const { locale } = useI18n();
  return (
    <div className="flex flex-wrap gap-2">
      {all.map((c) => (
        <label
          key={c.id}
          className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border px-3 has-checked:border-primary has-checked:bg-surface-alt has-disabled:cursor-default"
        >
          <input
            type="checkbox"
            className="size-4"
            checked={value.includes(c.id)}
            onChange={(e) =>
              onChange(e.target.checked ? [...value, c.id] : value.filter((v) => v !== c.id))
            }
          />
          <span aria-hidden>{c.icon}</span> {cityName(c, locale)}
        </label>
      ))}
    </div>
  );
}
