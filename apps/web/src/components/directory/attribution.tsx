import { createTranslator, type Locale } from '@nextzen/i18n';

/** The data licences ask for credit wherever the data is shown. */
export function Attribution({ locale }: { locale: Locale }) {
  const t = createTranslator(locale);
  return (
    <p className="text-sm text-text-muted">
      {t('directory.unverified')}{' '}
      <a
        href="https://docs.overturemaps.org/attribution/"
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-4"
      >
        {t('directory.attribution')}
      </a>{' '}
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-4"
      >
        © OpenStreetMap contributors (ODbL)
      </a>
    </p>
  );
}

export function DirectoryUnavailable({ locale }: { locale: Locale }) {
  return (
    <p role="alert" className="mx-auto max-w-3xl px-4 py-16 text-center text-lg">
      {createTranslator(locale)('directory.unavailable')}
    </p>
  );
}
