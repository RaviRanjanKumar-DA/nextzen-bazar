import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PAGE_SLUGS, type PageSlug } from '@nextzen/shared';
import { LegalDetails } from '@/components/legal-details';
import { PolicyPage } from '@/components/policy-page';
import { getLocale } from '@/lib/locale';
import { policyMetadata } from '@/lib/policy-seo';
import { getPage, getSiteInfo } from '@/lib/site';

type Props = { params: Promise<{ slug: string }> };
const isSlug = (s: string): s is PageSlug =>
  s !== 'about' && (PAGE_SLUGS as readonly string[]).includes(s);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return policyMetadata(isSlug(slug) ? await getPage(slug) : null, await getLocale());
}

export default async function LegalPage({ params }: Props) {
  const { slug } = await params;
  if (!isSlug(slug)) notFound();
  const page = await getPage(slug);
  if (!page) notFound();
  const locale = await getLocale();
  const legal = slug === 'grievance' ? (await getSiteInfo())?.legal : undefined;
  return (
    <PolicyPage
      page={page}
      locale={locale}
      extra={legal && <LegalDetails legal={legal} locale={locale} />}
    />
  );
}
