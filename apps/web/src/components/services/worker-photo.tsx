'use client';

import { fileUrl } from '@/lib/shop-utils';
import { cn } from '@/lib/utils';
import { useI18n } from '../i18n-provider';

export function WorkerPhoto({ id, name, big }: { id: string; name: string; big?: boolean }) {
  const { t } = useI18n();
  return (
    <img
      src={fileUrl(id)}
      alt={t('workerPhoto.alt', { name })}
      className={cn(
        'shrink-0 rounded-lg border border-border bg-surface-alt object-cover',
        big ? 'size-28' : 'size-16',
      )}
    />
  );
}
