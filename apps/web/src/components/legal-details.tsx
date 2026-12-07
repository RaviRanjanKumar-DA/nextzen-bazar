import { createTranslator, type Locale, type MessageKey } from '@nextzen/i18n';
import { telLink, type LegalSettings } from '@nextzen/shared';
import { formatPhone } from '@/lib/auth-utils';
import { Card } from './ui/card';

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-text-muted">{k}</dt>
          <dd className="font-medium break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Grievance officer + seller details (Consumer Protection (E-Commerce) Rules 2020). */
export function LegalDetails({ legal, locale }: { legal: LegalSettings; locale: Locale }) {
  const t = createTranslator(locale);
  const g = legal.grievance;
  const pick = (pairs: [MessageKey, React.ReactNode][]) =>
    pairs.filter(([, v]) => v).map(([k, v]) => [t(k), v] as [string, React.ReactNode]);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Card className="flex flex-col gap-3 p-6">
        <h2 className="text-lg font-bold">{t('pages.grievanceOfficer')}</h2>
        <Rows
          rows={pick([
            ['pages.name', g.name && `${g.name}${g.designation ? ` (${g.designation})` : ''}`],
            [
              'pages.phone',
              g.phone && (
                <a href={telLink(g.phone)} className="text-primary hover:underline">
                  {formatPhone(g.phone)}
                </a>
              ),
            ],
            [
              'pages.email',
              g.email && (
                <a href={`mailto:${g.email}`} className="text-primary hover:underline">
                  {g.email}
                </a>
              ),
            ],
            ['pages.available', g.hours],
          ])}
        />
      </Card>
      <Card className="flex flex-col gap-3 p-6">
        <h2 className="text-lg font-bold">{t('pages.seller')}</h2>
        <Rows
          rows={pick([
            ['pages.bizName', legal.legalName],
            ['pages.bizType', legal.businessType],
            ['pages.address', legal.address],
            ['pages.gstin', legal.gstin],
            ['pages.udyam', legal.udyam],
            ['pages.fssai', legal.fssai],
            ['pages.jurisdiction', legal.jurisdiction],
          ])}
        />
      </Card>
    </div>
  );
}
