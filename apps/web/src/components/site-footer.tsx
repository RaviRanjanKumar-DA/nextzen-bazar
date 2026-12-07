import { createTranslator, type Locale } from '@nextzen/i18n';
import {
  SOCIAL_LINKS,
  SUPPORT_PHONE,
  formatSupportHours,
  telLink,
  whatsappLink,
  type ContactSettings,
  type SiteInfo,
} from '@nextzen/shared';
import Link from 'next/link';
import { formatPhone } from '@/lib/auth-utils';
import { pageHref } from '@/lib/pages';
import { SocialIcon } from './social-icon';

const POLICIES = [
  'about',
  'privacy',
  'terms',
  'refund',
  'shipping',
  'cancellation',
  'grievance',
  'disclaimer',
] as const;

export function SiteFooter({ locale, site }: { locale: Locale; site: SiteInfo | null }) {
  const t = createTranslator(locale);
  const c: Partial<ContactSettings> = site?.contact ?? {};
  const phone = c.phone || `+91${SUPPORT_PHONE}`;
  const socials = [
    ...SOCIAL_LINKS.filter((s) => c[s.key]).map((s) => ({
      key: s.key as string,
      label: s.label as string,
      url: c[s.key]!,
    })),
    ...(c.others ?? []).map((o) => ({ ...o, key: 'website' })),
  ];
  const link = 'hover:text-text underline-offset-4 hover:underline';
  return (
    <footer className="border-t border-border bg-surface-alt">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-text-muted">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <a href={telLink(phone)} className={link}>
            {t('support.callUs', { phone: formatPhone(phone) })}
          </a>
          {c.whatsapp && (
            <a
              href={whatsappLink(c.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className={link}
            >
              {t('support.whatsapp')}
            </a>
          )}
          {c.email && (
            <a href={`mailto:${c.email}`} className={link}>
              {c.email}
            </a>
          )}
          {(c.schedule || c.hours) && (
            <span>
              {t('support.hours', {
                hours: [c.schedule && formatSupportHours(c.schedule, locale), c.hours]
                  .filter(Boolean)
                  .join(' · '),
              })}
            </span>
          )}
        </div>
        {socials.length > 0 && (
          <nav aria-label={t('support.followUs')} className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{t('support.followUs')}:</span>
            {socials.map((s) => (
              <a
                key={s.url}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={s.label}
                title={s.label}
                className="inline-flex size-9 items-center justify-center rounded-full bg-surface transition hover:scale-110"
              >
                <SocialIcon name={s.key} />
              </a>
            ))}
          </nav>
        )}
        <nav aria-label={t('pages.policies')} className="flex flex-wrap gap-x-4 gap-y-2">
          {POLICIES.map((p) => (
            <Link key={p} href={pageHref(p)} className={link}>
              {t(`pages.${p}`)}
            </Link>
          ))}
        </nav>
        {c.address && <p>{c.address}</p>}
        {site?.legal && (
          <p>
            {[
              site.legal.legalName,
              site.legal.businessType,
              site.legal.address !== c.address && site.legal.address,
              site.legal.gstin && `GSTIN ${site.legal.gstin}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
        <p>{t('support.rights', { year: new Date().getFullYear(), owner: t('app.name') })}</p>
      </div>
    </footer>
  );
}
