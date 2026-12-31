import { ApiError, type ApiClient } from '@nextzen/shared';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useI18n } from './i18n';
import { useSession } from './session';

type T = ReturnType<typeof useI18n>['t'];

/** The API's own message where it helps, else a general one in the reader's language. */
export function apiMessage(e: unknown, t: T): string {
  if (!(e instanceof ApiError)) return t('errors.generic');
  if (e.isNetwork) return t('errors.network');
  if (e.status === 429) return t('errors.tooMany');
  if (e.status === 401) return t('errors.sessionExpired');
  if (e.status >= 500) return t('errors.generic');
  const details = Array.isArray(e.details)
    ? (e.details as { message?: string }[]).map((d) => d.message).join(' · ')
    : '';
  return details || e.message || t('errors.generic');
}
export const apiReason = (e: unknown) =>
  e instanceof ApiError ? (e.details as { reason?: string } | undefined)?.reason : undefined;

type Options = { open?: boolean }; // open: needs no login

/** Loads data whenever the screen is shown or `key` changes. key = null waits. */
export function useLoad<D>(
  key: string | null,
  load: (api: ApiClient) => Promise<D>,
  { open }: Options = {},
) {
  const { api, status } = useSession();
  const { t } = useI18n();
  const [state, setState] = useState<{ key: string | null; data: D | null }>({ key, data: null });
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(load);
  latest.current = load;
  const turn = useRef(0); // an answer that comes after a newer question is ignored

  const reload = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const data = await latest.current(api);
      if (mine !== turn.current) return;
      setState({ key, data });
      setError(null);
      setMissing(false);
    } catch (e) {
      if (mine !== turn.current) return;
      setMissing(e instanceof ApiError && e.status === 404);
      setError(apiMessage(e, t));
    }
  }, [api, key, t]);

  const ready = key !== null && (open ? status !== 'loading' : status === 'in');
  useFocusEffect(
    useCallback(() => {
      if (ready) void reload();
    }, [ready, reload]),
  );
  const setData = useCallback(
    (data: D) => {
      turn.current++;
      setState({ key, data });
    },
    [key],
  );
  const refresh = () => {
    setRefreshing(true);
    void reload().finally(() => setRefreshing(false));
  };
  return {
    data: state.key === key ? state.data : null,
    setData,
    error,
    missing,
    reload,
    pull: { refreshing, refresh },
  };
}

/** Repeats while the screen is open and the app is in front. ms = null stops it. */
export function useEvery(ms: number | null, fn: () => unknown) {
  const focused = useIsFocused();
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    if (!ms || !focused) return;
    const timer = setInterval(() => AppState.currentState === 'active' && latest.current(), ms);
    return () => clearInterval(timer);
  }, [ms, focused]);
}

export interface Page<I> {
  items: I[];
  total: number;
}
/** A list that loads more while scrolling. `fresh`: starts again each time the screen is shown. */
export function usePages<I extends { id: string }, P extends Page<I>>(
  key: string | null,
  load: (api: ApiClient, page: number) => Promise<P>,
  { open, fresh }: Options & { fresh?: boolean } = {},
) {
  const { api, status } = useSession();
  const { t } = useI18n();
  const [state, setState] = useState<{ key: string; page: number; items: I[]; last: P } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(load);
  latest.current = load;
  const turn = useRef(0);
  const busy = useRef(false);

  const get = useCallback(
    async (page: number) => {
      if (key === null) return;
      const mine = ++turn.current;
      busy.current = true;
      try {
        const last = await latest.current(api, page);
        if (mine !== turn.current) return;
        setState((s) => {
          const before = page > 1 && s?.key === key ? s.items : [];
          const seen = new Set(before.map((i) => i.id)); // things move between pages meanwhile
          return {
            key,
            page,
            last,
            items: [...before, ...last.items.filter((i) => !seen.has(i.id))],
          };
        });
        setError(null);
      } catch (e) {
        if (mine === turn.current) setError(apiMessage(e, t));
      } finally {
        if (mine === turn.current) busy.current = false;
      }
    },
    [api, key, t],
  );
  const ready = key !== null && (open ? status !== 'loading' : status === 'in');
  const shownKey = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!ready || (!fresh && shownKey.current === key)) return;
      shownKey.current = key;
      void get(1);
    }, [ready, fresh, key, get]),
  );
  const s = state?.key === key ? state : null;
  return {
    items: s?.items ?? null,
    last: s?.last ?? null,
    error,
    more: () => {
      if (s && !busy.current && s.last.items.length && s.items.length < s.last.total)
        void get(s.page + 1);
    },
    reload: () => get(1),
    pull: {
      refreshing,
      refresh: () => {
        setRefreshing(true);
        void get(1).finally(() => setRefreshing(false));
      },
    },
  };
}

/** Runs one action at a time, with a busy flag and a readable error. */
export function useAction() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(apiMessage(e, t));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}
