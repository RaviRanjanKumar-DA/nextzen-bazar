'use client';

import { MAX_QTY } from '@nextzen/shared';
import { useCart } from '@/components/cart-provider';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** "Add" that turns into − 1 +. `name` tells screen readers which product it is. */
export function QtyButton({
  variantId,
  name,
  max = MAX_QTY,
  large,
}: {
  variantId: string;
  name: string;
  max?: number;
  large?: boolean;
}) {
  const { t } = useI18n();
  const { ready, qtyOf, setQty } = useCart();
  const qty = qtyOf(variantId);
  if (!qty)
    return (
      <Button
        size={large ? 'lg' : 'sm'}
        variant={large ? 'accent' : 'outline'}
        block
        disabled={!ready}
        aria-label={`${t('shop.addToCart')}: ${name}`}
        className={large ? '' : 'border-primary text-primary'}
        onClick={() => setQty(variantId, 1)}
      >
        {large ? t('shop.addToCart') : t('shop.add')}
      </Button>
    );
  const step = 'flex-1 font-bold disabled:opacity-40';
  return (
    <div
      role="group"
      aria-label={name}
      className={cn(
        'flex items-stretch rounded-md bg-primary text-on-primary',
        large ? 'min-h-12 text-xl' : 'min-h-9',
      )}
    >
      <button
        type="button"
        className={step}
        aria-label={t('shop.less')}
        onClick={() => setQty(variantId, qty - 1)}
      >
        −
      </button>
      <span className="flex min-w-8 items-center justify-center font-semibold" aria-live="polite">
        {qty}
      </span>
      <button
        type="button"
        className={step}
        aria-label={t('shop.more')}
        disabled={qty >= max}
        onClick={() => setQty(variantId, qty + 1)}
      >
        +
      </button>
    </div>
  );
}
