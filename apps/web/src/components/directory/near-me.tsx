'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui/button';
import { directoryHref, type DirectorySearch } from '@/lib/directory';

/** Sorts by distance. Location is asked for only on click and rounded to about 100 m. */
export function NearMe({ city, search }: { city: string; search: DirectorySearch }) {
  const { t } = useI18n();
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const go = (near?: string) =>
    router.push(directoryHref(city, { ...search, near, page: undefined }));
  const locate = () => {
    if (search.near) return go();
    if (!navigator.geolocation) return setState('failed');
    setState('busy');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setState('idle');
        go(`${coords.latitude.toFixed(3)},${coords.longitude.toFixed(3)}`);
      },
      () => setState('failed'),
      { timeout: 10_000, maximumAge: 300_000 },
    );
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="button"
        size="sm"
        variant={search.near ? 'accent' : 'outline'}
        aria-pressed={!!search.near}
        disabled={state === 'busy'}
        onClick={locate}
      >
        <span aria-hidden>📍</span>
        {state === 'busy'
          ? t('directory.locating')
          : search.near
            ? `${t('directory.nearMeOn')} ✕`
            : t('directory.nearMe')}
      </Button>
      {state === 'failed' && (
        <p role="alert" className="text-sm text-danger">
          {t('directory.locationDenied')}
        </p>
      )}
    </div>
  );
}
