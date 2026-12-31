'use client';

import { Card } from '@/components/ui/card';
import { ProviderForm } from '../provider-form';
import { useProvider } from '../provider-shell';

export default function ProviderSettings() {
  const { provider, update } = useProvider();
  return (
    <Card className="max-w-2xl">
      <ProviderForm provider={provider} onSaved={update} />
    </Card>
  );
}
