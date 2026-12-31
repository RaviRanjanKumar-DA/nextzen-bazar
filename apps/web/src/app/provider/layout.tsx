import type { ReactNode } from 'react';
import { privateMetadata } from '@/lib/private-page';
import { ProviderShell } from './provider-shell';

export const generateMetadata = privateMetadata('provider.title', '/provider');

export default function ProviderLayout({ children }: { children: ReactNode }) {
  return <ProviderShell>{children}</ProviderShell>;
}
