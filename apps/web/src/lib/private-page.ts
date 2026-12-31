import type { Metadata } from 'next';
import { createTranslator, type MessageKey } from '@nextzen/i18n';
import { getLocale } from './locale';
import { buildMetadata } from './seo';

/** Metadata for pages that belong to one person (cart, orders…): titled, never indexed. */
export const privateMetadata = (title: MessageKey, path: string) => async (): Promise<Metadata> => {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return buildMetadata({
    title: t(title),
    description: t('seo.description'),
    path,
    locale,
    noIndex: true,
  });
};
