'use client';

import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui/button';

export function Pager({
  page,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  const { t } = useI18n();
  const pages = Math.ceil(total / pageSize);
  if (pages < 2) return null;
  return (
    <div className="flex items-center justify-center gap-3">
      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {t('admin.prev')}
      </Button>
      <span className="text-sm text-text-muted">{t('admin.pageOf', { page, pages })}</span>
      <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {t('admin.next')}
      </Button>
    </div>
  );
}
