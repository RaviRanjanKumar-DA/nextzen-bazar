import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PolicyPage } from '@/components/policy-page';
import { getLocale } from '@/lib/locale';
import { policyMetadata } from '@/lib/policy-seo';
import { getPage } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  return policyMetadata(await getPage('about'), await getLocale());
}

export default async function AboutPage() {
  const page = await getPage('about');
  if (!page) notFound();
  return <PolicyPage page={page} locale={await getLocale()} />;
}
