import type { Metadata } from 'next';
import { createTranslator } from '@nextzen/i18n';
import { MODULES, PILOT_MODULES } from '@nextzen/shared';
import { JsonLd } from '@/components/json-ld';
import { Card } from '@/components/ui/card';
import { getLocale } from '@/lib/locale';
import { buildMetadata, serviceListJsonLd, webPageJsonLd } from '@/lib/seo';
import { cn } from '@/lib/utils';

const ICONS: Record<(typeof MODULES)[number], string> = {
  shop: '🛍️',
  home_services: '🛠️',
  health: '🩺',
  property: '🏠',
  rental: '🛵',
  travel: '🚆',
  govt: '📄',
  garden: '🌿',
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return buildMetadata({
    description: t('seo.homeDescription'),
    shareTitle: `${t('app.name')} — ${t('app.tagline')}`,
    keywords: [t('seo.keywords'), ...MODULES.map((m) => t(`modules.${m}`))],
    path: '/',
    locale,
  });
}

export default async function HomePage() {
  const locale = await getLocale();
  const t = createTranslator(locale);
  const city = t('home.cityPatna');
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <JsonLd
        data={[
          webPageJsonLd({
            type: 'CollectionPage',
            name: `${t('app.name')} — ${t('app.tagline')}`,
            description: t('seo.homeDescription'),
            path: '/',
            locale,
          }),
          serviceListJsonLd(
            t('home.whatDoYouNeed'),
            MODULES.map((m) => t(`modules.${m}`)),
          ),
        ]}
      />
      <section className="rounded-xl bg-primary px-6 py-10 text-on-primary sm:px-10">
        <span className="inline-block rounded-full bg-accent px-3 py-1 text-sm font-semibold text-on-accent">
          {t('home.comingSoon', { city })}
        </span>
        <h1 className="mt-4 max-w-2xl text-3xl font-extrabold sm:text-4xl">{t('app.tagline')}</h1>
      </section>

      <h2 className="mt-10 mb-4 text-2xl font-bold">{t('home.whatDoYouNeed')}</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {MODULES.map((m) => {
          const pilot = PILOT_MODULES.includes(m);
          return (
            <li key={m}>
              <Card className={cn('flex h-full flex-col gap-2', !pilot && 'opacity-70')}>
                <span aria-hidden className="text-3xl">
                  {ICONS[m]}
                </span>
                <span className="font-semibold">{t(`modules.${m}`)}</span>
                <span
                  className={cn(
                    'mt-auto w-fit rounded-full px-2 py-0.5 text-xs font-semibold',
                    pilot ? 'bg-accent text-on-accent' : 'bg-surface-alt text-text-muted',
                  )}
                >
                  {pilot ? t('home.comingSoon', { city }) : t('home.soon')}
                </span>
              </Card>
            </li>
          );
        })}
      </ul>

      <Card className="mt-6 flex items-start gap-4 bg-surface-alt">
        <span aria-hidden className="text-3xl">
          💬
        </span>
        <div>
          <h2 className="text-lg font-bold">{t('home.assistantTitle')}</h2>
          <p className="text-text-muted">{t('home.assistantText')}</p>
        </div>
      </Card>
    </div>
  );
}
