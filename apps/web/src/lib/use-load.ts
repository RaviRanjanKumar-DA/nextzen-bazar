'use client';

import type { ApiClient } from '@nextzen/shared';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { apiMessage } from './admin';

/** Sends logged-out visitors to the login page and back here afterwards. True once logged in. */
export function useLoggedIn(): boolean {
  const { status } = useSession();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (status === 'out') router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [status, router, path]);
  return status === 'in';
}

/**
 * Loads data once logged in, and again whenever `key` changes or reload() is called.
 * An answer that arrives after a newer request is ignored. key = null waits.
 */
export function useLoad<T>(key: string | null, load: (api: ApiClient) => Promise<T>) {
  const { api, status } = useSession();
  const { t } = useI18n();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(load);
  latest.current = load;
  const turn = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const d = await latest.current(api);
      if (mine !== turn.current) return;
      setData(d);
      setError(null);
    } catch (e) {
      if (mine === turn.current) setError(apiMessage(e, t('errors.generic')));
    }
  }, [api, t]);

  useEffect(() => {
    if (status === 'in' && key !== null) void reload();
  }, [status, key, reload]);
  return { data, setData, error, reload };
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
      setError(apiMessage(e, t('errors.generic')));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}
