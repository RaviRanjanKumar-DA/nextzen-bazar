import type { Metadata } from 'next';
import { createTranslator } from '@nextzen/i18n';
import { JoinSteps } from '@/components/join-steps';
import { getLocale } from '@/lib/locale';
import { buildMetadata } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return buildMetadata({
    title: t('sell.title'),
    description: t('sell.intro'),
    path: '/sell',
    locale,
  });
}

export default async function SellPage() {
  const t = createTranslator(await getLocale());
  return (
    <JoinSteps t={t} page="sell" href="/vendor">
      <p className="text-sm text-text-muted">{t('sell.rules')}</p>
    </JoinSteps>
  );
}
