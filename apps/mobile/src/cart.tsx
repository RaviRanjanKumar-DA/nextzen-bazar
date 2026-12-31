import AsyncStorage from '@react-native-async-storage/async-storage';
import { MAX_CART_LINES, MAX_QTY, cartSchema, type CartLine } from '@nextzen/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useSession } from './session';

type Cart = {
  /** False until the saved cart has been read (avoids a flash of "empty cart"). */
  ready: boolean;
  items: CartLine[];
  count: number;
  qtyOf: (variantId: string) => number;
  setQty: (variantId: string, qty: number) => void; // 0 removes
  remove: (variantIds: string[]) => void;
};
const Ctx = createContext<Cart | null>(null);

/** `owner`: whose cart this phone holds. null = a guest cart, joined to the account on login. */
type Saved = { owner: string | null; items: CartLine[] };
const KEY = 'nz_cart';
const EMPTY: Saved = { owner: null, items: [] };

async function readSaved(): Promise<Saved> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '') as Saved;
    const c = cartSchema.safeParse({ items: v.items });
    return c.success ? { owner: v.owner ?? null, items: c.data.items } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { status, user, api } = useSession();
  const [saved, setSaved] = useState<Saved>(EMPTY);
  const [ready, setReady] = useState(false);
  const now = useRef(saved); // the newest cart, also between renders
  const queue = useRef(Promise.resolve()); // saves go out one after another, newest last

  const store = useCallback((s: Saved) => {
    now.current = s;
    setSaved(s);
    // Storage full: the cart still works until the app is closed.
    AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => undefined);
  }, []);

  useEffect(() => {
    void readSaved().then((s) => {
      now.current = s;
      setSaved(s);
      setReady(true);
    });
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (!ready) return;
    const { owner, items } = now.current;
    if (status === 'out' && owner) store(EMPTY); // logged out: their cart stays in the account
    if (status !== 'in' || !userId) return;
    // Same person: the account's cart is the truth. A guest's cart is joined to it.
    const guest = owner ? [] : items;
    const load = guest.length
      ? api.post<{ items: CartLine[] }>('/cart/merge', { items: guest })
      : api.get<{ items: CartLine[] }>('/cart');
    load
      .then((c) => {
        // Keep a change made while this was loading.
        if (now.current.items === items) store({ owner: userId, items: c.items });
      })
      .catch(() => undefined); // offline: keep the local copy
  }, [ready, status, userId, api, store]);

  const change = useCallback(
    (items: CartLine[]) => {
      store({ owner: userId ?? now.current.owner, items });
      if (!userId) return;
      queue.current = queue.current.then(async () => {
        if (now.current.items !== items) return; // a newer change is right behind
        await api.put('/cart', { items }).catch(() => undefined);
      });
    },
    [api, store, userId],
  );

  const value = useMemo<Cart>(() => {
    const { items } = saved;
    return {
      ready,
      items,
      count: items.reduce((n, i) => n + i.qty, 0),
      qtyOf: (id) => items.find((i) => i.variantId === id)?.qty ?? 0,
      setQty: (variantId, wanted) => {
        const qty = Math.min(MAX_QTY, wanted);
        const cur = now.current.items;
        if (qty <= 0) return change(cur.filter((i) => i.variantId !== variantId));
        if (cur.some((i) => i.variantId === variantId))
          return change(cur.map((i) => (i.variantId === variantId ? { variantId, qty } : i)));
        if (cur.length < MAX_CART_LINES) change([...cur, { variantId, qty }]);
      },
      remove: (ids) => change(now.current.items.filter((i) => !ids.includes(i.variantId))),
    };
  }, [saved, ready, change]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart(): Cart {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCart outside CartProvider');
  return v;
}
