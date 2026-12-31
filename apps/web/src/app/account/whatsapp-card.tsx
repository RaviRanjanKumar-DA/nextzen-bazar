'use client';

import type { Me } from '@nextzen/shared';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { useAction } from '@/lib/use-load';

/** Order and booking news on WhatsApp, on or off. */
export function WhatsappCard({ me, onChange }: { me: Me; onChange: (me: Me) => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [next, setNext] = useState<boolean | null>(null); // shown at once, before the answer
  if (!me.phone) return null;
  return (
    <Card>
      <label className="flex items-start justify-between gap-4">
        <span>
          <span className="block font-bold">{t('whatsapp.alertsTitle')}</span>
          <span className="text-sm text-text-muted">{t('whatsapp.alertsText')}</span>
        </span>
        <input
          type="checkbox"
          className="mt-1 size-5 shrink-0 accent-primary"
          checked={next ?? me.whatsappAlerts}
          disabled={busy}
          onChange={(e) => {
            const whatsappAlerts = e.target.checked;
            setNext(whatsappAlerts);
            void run(async () =>
              onChange(await api.patch<Me>('/auth/me', { whatsappAlerts })),
            ).then(() => setNext(null));
          }}
        />
      </label>
      {error && <Notice kind="error">{error}</Notice>}
    </Card>
  );
}
