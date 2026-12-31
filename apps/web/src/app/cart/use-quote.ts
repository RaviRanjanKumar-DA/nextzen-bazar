'use client';

import type { CartQuote } from '@nextzen/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCart } from '@/components/cart-provider';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { apiMessage } from '@/lib/admin';

/** The API's price for the current cart in a city; re-asked whenever the cart changes. */
export function useQuote(city: string | null, coupon: string | null = null) {
  const { api } = useSession();
  const { t } = useI18n();
  const { ready, items } = useCart();
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++turn.current;
    if (!city || !items.length) return setQuote(null);
    try {
      // A coupon depends on who is asking, so that price needs the login.
      const q = coupon
        ? await api.post<CartQuote>('/cart/quote', { items }, { query: { city, coupon } })
        : await api.post<CartQuote>('/shop/quote', { items }, { query: { city }, auth: false });
      if (mine !== turn.current) return;
      setQuote(q);
      setError(null);
    } catch (e) {
      if (mine === turn.current) setError(apiMessage(e, t('errors.generic')));
    }
  }, [api, items, city, coupon, t]);
  useEffect(() => {
    if (ready) void reload();
  }, [ready, reload]);
  return { quote, error, reload };
}
