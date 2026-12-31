'use client';

import { Card } from '@/components/ui/card';
import { PhotoCard } from '../photo-card';
import { ProviderForm } from '../provider-form';
import { useProvider } from '../provider-shell';

export default function ProviderSettings() {
  const { provider, update } = useProvider();
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <PhotoCard provider={provider} onSaved={update} />
      <Card>
        <ProviderForm provider={provider} onSaved={update} />
      </Card>
    </div>
  );
}
