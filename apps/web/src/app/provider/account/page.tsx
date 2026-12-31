'use client';

import { PartnerAccountView } from '@/components/partner-account';
import { useProvider } from '../provider-shell';

export default function ProviderAccount() {
  return <PartnerAccountView base="/provider" name={useProvider().provider.name} />;
}
