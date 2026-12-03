'use client';

import { LOCALES } from '@nextzen/i18n';
import { cn } from '@/lib/utils';
import { useI18n } from './i18n-provider';

export function LanguageToggle() {
  const { locale, setLocale, t, switching } = useI18n();
  return (
    <div
      role="group"
      aria-label={t('language.label')}
      className={cn(
        'inline-flex rounded-full border border-border p-0.5',
        switching && 'opacity-60',
      )}
    >
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={locale === l}
          onClick={() => locale !== l && setLocale(l)}
          className={cn(
            'min-h-9 rounded-full px-3 text-sm font-semibold',
            locale === l ? 'bg-primary text-on-primary' : 'text-text-muted hover:text-text',
          )}
        >
          {t(`language.${l}`)}
        </button>
      ))}
    </div>
  );
}
