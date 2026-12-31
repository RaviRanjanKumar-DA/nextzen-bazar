import type { Metadata } from 'next';
import Link from 'next/link';
import { createTranslator } from '@nextzen/i18n';
import { buttonVariants } from '@/components/ui/button';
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
    <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10">
      <header>
        <h1 className="text-3xl font-extrabold text-balance sm:text-4xl">{t('sell.title')}</h1>
        <p className="mt-3 text-lg text-text-muted">{t('sell.intro')}</p>
      </header>
      <ol className="flex flex-col gap-4">
        {([1, 2, 3, 4] as const).map((n) => (
          <li key={n} className="flex gap-4">
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-on-accent"
            >
              {n}
            </span>
            <div>
              <h2 className="font-bold">{t(`sell.step${n}`)}</h2>
              <p className="text-text-muted">{t(`sell.step${n}Text`)}</p>
            </div>
          </li>
        ))}
      </ol>
      <Link href="/vendor" className={`${buttonVariants({ size: 'lg' })} self-start`}>
        {t('sell.start')}
      </Link>
      <p className="text-sm text-text-muted">{t('sell.rules')}</p>
    </div>
  );
}
