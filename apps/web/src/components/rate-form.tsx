'use client';

import { useState, type FormEvent } from 'react';
import { useAction } from '@/lib/use-load';
import { cn } from '@/lib/utils';
import { useI18n } from './i18n-provider';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Notice } from './ui/notice';

/** Stars first; the comment box shows once a star is chosen. */
export function RateForm({
  label,
  onSend,
}: {
  label: string;
  onSend: (r: { rating: number; comment: string }) => Promise<unknown>;
}) {
  const { t } = useI18n();
  const { busy, error, run } = useAction();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => onSend({ rating, comment }));
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div role="radiogroup" aria-label={label} className="flex items-center gap-1">
        <span className="text-sm text-text-muted">{label}</span>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={t('shop.ratingOf', { rating: n })}
            onClick={() => setRating(n)}
            className={cn('px-1 text-2xl', n <= rating ? 'text-accent' : 'text-border')}
          >
            ★
          </button>
        ))}
      </div>
      {rating > 0 && (
        <div className="flex gap-2">
          <Input
            aria-label={t('orders.comment')}
            placeholder={t('orders.comment')}
            maxLength={1000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <Button disabled={busy}>{t('orders.send')}</Button>
        </div>
      )}
      {error && <Notice kind="error">{error}</Notice>}
    </form>
  );
}
