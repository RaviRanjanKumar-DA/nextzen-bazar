'use client';

import { formatINR, MAX_SERVICE_QTY, type ServiceView } from '@nextzen/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui/button';
import { duration, readPicks, savePicks, type Picks } from '@/lib/service-utils';
import { cityName } from '@/lib/shop-utils';

export function PriceList({
  slug,
  services,
  canBook,
}: {
  slug: string;
  services: ServiceView[];
  canBook: boolean;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [picks, setPicks] = useState<Picks>({});
  useEffect(() => setPicks(readPicks(slug)), [slug]);
  const set = (id: string, qty: number) => {
    const next = { ...picks, [id]: qty };
    if (!qty) delete next[id];
    setPicks(next);
    savePicks(slug, next);
  };
  const chosen = services.filter((s) => picks[s.id]);
  const count = chosen.reduce((n, s) => n + picks[s.id]!, 0);
  const total = chosen.reduce((n, s) => n + s.pricePaise * picks[s.id]!, 0);
  const step = 'min-w-9 font-bold disabled:opacity-40';
  return (
    <section>
      <h2 className="mb-2 text-lg font-bold">{t('services.choose')}</h2>
      <ul className="flex flex-col gap-3">
        {services.map((s) => {
          const name = cityName(s, locale);
          const details = locale === 'hi' ? (s.detailsHi ?? s.detailsEn) : s.detailsEn;
          const qty = picks[s.id] ?? 0;
          return (
            <li
              key={s.id}
              className="flex items-center justify-between gap-4 rounded-lg border border-border bg-surface p-4"
            >
              <div className="min-w-0">
                <h3 className="font-semibold">{name}</h3>
                {details && <p className="text-sm text-text-muted">{details}</p>}
                <p className="mt-1">
                  <b>{formatINR(s.pricePaise)}</b>{' '}
                  <span className="text-sm text-text-muted">
                    · {t('services.minutes', { time: duration(t, s.minutes) })}
                  </span>
                </p>
              </div>
              {canBook &&
                (qty ? (
                  <div
                    role="group"
                    aria-label={name}
                    className="flex min-h-9 shrink-0 items-stretch rounded-md bg-primary text-on-primary"
                  >
                    <button
                      type="button"
                      className={step}
                      aria-label={t('shop.less')}
                      onClick={() => set(s.id, qty - 1)}
                    >
                      −
                    </button>
                    <span
                      aria-live="polite"
                      className="flex min-w-6 items-center justify-center font-semibold"
                    >
                      {qty}
                    </span>
                    <button
                      type="button"
                      className={step}
                      aria-label={t('shop.more')}
                      disabled={qty >= MAX_SERVICE_QTY}
                      onClick={() => set(s.id, qty + 1)}
                    >
                      +
                    </button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0 border-primary text-primary"
                    aria-label={`${t('shop.add')}: ${name}`}
                    onClick={() => set(s.id, 1)}
                  >
                    {t('shop.add')}
                  </Button>
                ))}
            </li>
          );
        })}
      </ul>
      {canBook && count > 0 && (
        <div className="sticky bottom-20 z-5 mt-4 flex items-center justify-between gap-3 rounded-lg bg-primary p-3 pl-4 text-on-primary shadow-lg md:bottom-4">
          <span className="font-semibold">
            {t('services.total', { count, amount: formatINR(total) })}
          </span>
          <Button variant="accent" onClick={() => router.push(`/services/${slug}/book`)}>
            {t('services.next')}
          </Button>
        </div>
      )}
    </section>
  );
}
