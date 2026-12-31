import { cityName } from '@nextzen/shared';
import { Choice } from './bits';
import { useI18n } from './i18n';
import { useSite } from './site';

export function CityPicker() {
  const { t, locale } = useI18n();
  const { city, cities, setCity } = useSite();
  return (
    <Choice
      label={`📍 ${t('shop.city')}`}
      scroll
      options={cities.map((c) => ({ value: c.slug, label: cityName(c, locale) }))}
      value={city.slug}
      onChange={setCity}
    />
  );
}
