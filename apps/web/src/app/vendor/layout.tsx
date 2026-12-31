import type { ReactNode } from 'react';
import { privateMetadata } from '@/lib/private-page';
import { VendorShell } from './vendor-shell';

export const generateMetadata = privateMetadata('vendor.myShop', '/vendor');

export default function VendorLayout({ children }: { children: ReactNode }) {
  return <VendorShell>{children}</VendorShell>;
}
