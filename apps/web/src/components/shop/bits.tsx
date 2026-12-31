import { discountPercent, formatINR, type OrderStatus } from '@nextzen/shared';
import type { createTranslator } from '@nextzen/i18n';
import { fileUrl } from '@/lib/shop-utils';
import { cn } from '@/lib/utils';

type T = ReturnType<typeof createTranslator>;

/** Product photo, or the category's picture when there is none. */
export function ProductImage({
  id,
  icon,
  alt,
  className,
  eager,
}: {
  id: string | null;
  icon: string;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  return (
    <span
      className={cn(
        'flex aspect-square items-center justify-center overflow-hidden rounded-md bg-surface-alt',
        className,
      )}
    >
      {id ? (
        // Photos are already made small when the shop uploads them.
        <img
          src={fileUrl(id)}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className="size-full object-contain"
        />
      ) : (
        <span aria-hidden className="text-[2.5em] leading-none">
          {icon}
        </span>
      )}
    </span>
  );
}

export function Price({
  t,
  pricePaise,
  mrpPaise,
  large,
}: {
  t: T;
  pricePaise: number;
  mrpPaise: number;
  large?: boolean;
}) {
  const off = discountPercent(mrpPaise, pricePaise);
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <span className={cn('font-bold', large ? 'text-3xl' : 'text-lg')}>
        {formatINR(pricePaise)}
      </span>
      {mrpPaise > pricePaise && (
        <s className="text-sm text-text-muted">
          <span className="sr-only">{t('shop.mrp')} </span>
          {formatINR(mrpPaise)}
        </s>
      )}
      {off > 0 && (
        <span className="text-sm font-semibold text-success">
          {t('shop.off', { percent: off })}
        </span>
      )}
    </span>
  );
}

export function Rating({ t, value, count }: { t: T; value: number | null; count?: number }) {
  if (!value) return null;
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <span
        className="rounded-sm bg-success px-1.5 font-semibold text-surface"
        aria-label={t('shop.ratingOf', { rating: value })}
      >
        {value} ★
      </span>
      {count !== undefined && <span className="text-text-muted">({count})</span>}
    </span>
  );
}

const STATUS_COLOR: Record<OrderStatus, string> = {
  payment_pending: 'bg-accent text-on-accent',
  placed: 'bg-accent text-on-accent',
  accepted: 'bg-surface-alt text-info',
  packed: 'bg-surface-alt text-info',
  out_for_delivery: 'bg-surface-alt text-info',
  delivered: 'bg-surface-alt text-success',
  rejected: 'bg-surface-alt text-danger',
  cancelled: 'bg-surface-alt text-danger',
};
export function StatusChip({ t, status }: { t: T; status: OrderStatus }) {
  return (
    <span
      className={cn(
        'rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap',
        STATUS_COLOR[status],
      )}
    >
      {t(`orders.${status}`)}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  children,
}: {
  icon: string;
  title: string;
  text?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-12 text-center">
      <span aria-hidden className="text-5xl">
        {icon}
      </span>
      <h2 className="text-xl font-bold">{title}</h2>
      {text && <p className="max-w-md text-text-muted">{text}</p>}
      {children}
    </div>
  );
}
