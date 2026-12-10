import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createTranslator } from '@nextzen/i18n';
import { getLocale } from '@/lib/locale';
import { buildMetadata } from '@/lib/seo';
import { AdminShell } from './admin-shell';

// Server wrapper so the admin area can carry metadata: titled, never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return buildMetadata({
    title: t('admin.title'),
    description: t('seo.adminDescription'),
    path: '/admin',
    locale,
    noIndex: true,
  });
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
