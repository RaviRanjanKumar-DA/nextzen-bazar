'use client';

import type { ProviderView } from '@nextzen/shared';
import type { ChangeEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { WorkerPhoto } from '@/components/services/worker-photo';
import { useSession } from '@/components/session-provider';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { resizeImage } from '@/lib/resize-image';
import { useAction } from '@/lib/use-load';
import { cn } from '@/lib/utils';

/** The worker's face: customers see who will come, once staff compared it with the ID. */
export function PhotoCard({
  provider: p,
  onSaved,
}: {
  provider: ProviderView;
  onSaved: (p: ProviderView) => void;
}) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, setError, run } = useAction();
  const upload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // the same photo can be picked again
    if (!file) return;
    void run(async () => {
      const blob = await resizeImage(file).catch(() => null);
      if (!blob) return setError(t('vendor.badPhoto', { name: file.name }));
      onSaved((await api.post<{ provider: ProviderView }>('/provider/photo', blob)).provider);
    });
  };
  return (
    <Card className="flex items-start gap-4">
      {p.photoId && <WorkerPhoto id={p.photoId} name={p.name} big />}
      <div className="flex flex-col items-start gap-2">
        <h2 className="font-bold">{t('workerPhoto.title')}</h2>
        {p.photoId ? (
          <p className={p.photoChecked ? 'text-success' : 'text-text-muted'}>
            {t(p.photoChecked ? 'workerPhoto.ok' : 'workerPhoto.waiting')}
          </p>
        ) : (
          <p className="text-sm text-text-muted">{t('workerPhoto.text')}</p>
        )}
        <label
          className={cn(
            buttonVariants({ size: 'sm', variant: p.photoId ? 'outline' : 'primary' }),
            'cursor-pointer focus-within:outline-2',
            busy && 'pointer-events-none opacity-60',
          )}
        >
          {busy ? t('common.loading') : t(p.photoId ? 'workerPhoto.change' : 'workerPhoto.add')}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={upload}
          />
        </label>
        {error && <Notice kind="error">{error}</Notice>}
      </div>
    </Card>
  );
}
