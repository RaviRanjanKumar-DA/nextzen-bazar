import { createTranslator, type Locale } from '@nextzen/i18n';
import type { DirectorySummary } from '@nextzen/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { directoryHref, localName, type DirectorySearch } from '@/lib/directory';

/** Plain GET form: works without JavaScript, and every search has its own link to share. */
export function DirectorySearchForm({
  summary,
  search,
  locale,
}: {
  summary: DirectorySummary;
  search: DirectorySearch;
  locale: Locale;
}) {
  const t = createTranslator(locale);
  return (
    <form
      role="search"
      action={directoryHref(summary.slug, { category: search.category })}
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
    >
      <label className="flex flex-1 flex-col gap-1 text-sm font-semibold">
        {t('directory.searchLabel')}
        <Input
          type="search"
          name="q"
          maxLength={80}
          defaultValue={search.q}
          placeholder={t('directory.placeholder')}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold sm:w-56">
        {t('directory.area')}
        <select
          name="area"
          defaultValue={search.area ?? ''}
          className="min-h-11 w-full rounded-md border border-border bg-surface px-3 text-base text-text"
        >
          <option value="">{t('directory.allAreas')}</option>
          {summary.areas.map((a) => (
            <option key={a.nameEn} value={a.nameEn}>
              {localName(a, locale)} ({a.count})
            </option>
          ))}
        </select>
      </label>
      {search.near && <input type="hidden" name="near" value={search.near} />}
      <Button type="submit" variant="accent">
        {t('common.search')}
      </Button>
    </form>
  );
}
