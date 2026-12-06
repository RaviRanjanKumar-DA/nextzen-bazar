import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PolicyPage } from '@/components/policy-page';
import { getLocale } from '@/lib/locale';
import { getPage } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPage('about');
  return { title: page?.[await getLocale()].title };
}

export default async function AboutPage() {
  const page = await getPage('about');
  if (!page) notFound();
  return <PolicyPage page={page} locale={await getLocale()} />;
}
