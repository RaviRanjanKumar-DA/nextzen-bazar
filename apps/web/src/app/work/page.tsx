import type { Metadata } from 'next';
import { createTranslator } from '@nextzen/i18n';
import { JoinSteps } from '@/components/join-steps';
import { getLocale } from '@/lib/locale';
import { buildMetadata } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return buildMetadata({
    title: t('work.title'),
    description: t('work.intro'),
    path: '/work',
    locale,
  });
}

export default async function WorkPage() {
  const t = createTranslator(await getLocale());
  return <JoinSteps t={t} page="work" href="/provider" />;
}
