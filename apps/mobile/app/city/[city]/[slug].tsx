import {
  cityName,
  formatDateIST,
  telLink,
  whatsappLink,
  type DirectoryDetail,
} from '@nextzen/shared';
import { Stack, useLocalSearchParams } from 'expo-router';
import { LoadedScreen, openUrl } from '@/bits';
import { addressLine, directionsUrl } from '@/directory';
import { Credit } from '@/directory-credit';
import { useI18n } from '@/i18n';
import { formatPhone } from '@/lib/format';
import { useLoad } from '@/load';
import { SITE_URL, useSite } from '@/site';
import { Button, Card, Screen, Txt } from '@/ui';

const PROVIDERS: Record<string, string> = { meta: 'Meta', DAC: 'DAC Group' };

export default function Listing() {
  const { t, locale } = useI18n();
  const { site } = useSite();
  const { city, slug } = useLocalSearchParams<{ city: string; slug: string }>();
  const load = useLoad(
    slug,
    (a) =>
      a.get<DirectoryDetail>(
        `/directory/${encodeURIComponent(city)}/listings/${encodeURIComponent(slug)}`,
        { auth: false },
      ),
    { open: true },
  );
  return (
    <LoadedScreen load={load}>
      {(l) => (
        <Screen pull={load.pull}>
          <Stack.Screen options={{ title: l.name }} />
          <Txt size="2xl" weight="700">
            {l.category.icon} {l.name}
          </Txt>
          <Card>
            <Txt muted>{t('directory.category')}</Txt>
            <Txt>{cityName(l.category, locale)}</Txt>
            <Txt muted>{t('directory.address')}</Txt>
            <Txt>{addressLine(l, locale) || t('directory.noAddress')}</Txt>
            <Txt muted>{t('directory.phone')}</Txt>
            <Txt>{l.phone ? formatPhone(l.phone) : t('directory.noPhone')}</Txt>
          </Card>
          {l.phone && (
            <Button
              title={`📞 ${t('directory.call')}`}
              onPress={() => openUrl(telLink(l.phone!))}
            />
          )}
          <Button
            variant="outline"
            title={t('directory.directions')}
            onPress={() => openUrl(directionsUrl(l, l.city.nameEn))}
          />
          {l.website && /^https?:\/\//.test(l.website) && (
            <Button
              variant="outline"
              title={t('directory.website')}
              onPress={() => openUrl(l.website!)}
            />
          )}
          <Txt size="sm" muted>
            {l.source.dataset === 'owner'
              ? t('directory.ownerSource')
              : l.source.dataset === 'osm'
                ? t('directory.sourceOsm')
                : t('directory.source', {
                    provider: PROVIDERS[l.source.provider] ?? l.source.provider,
                  })}
            {l.source.updatedAt &&
              ` · ${t('directory.sourceUpdated', { date: formatDateIST(l.source.updatedAt, locale) })}`}
          </Txt>
          {site?.contact.whatsapp && (
            <Button
              small
              variant="link"
              title={t('directory.report')}
              onPress={() =>
                openUrl(
                  whatsappLink(
                    site.contact.whatsapp!,
                    t('directory.reportText', {
                      name: l.name,
                      url: `${SITE_URL}/city/${l.city.slug}/${l.id}`,
                    }),
                  ),
                )
              }
            />
          )}
          {l.source.dataset !== 'owner' && <Credit />}
        </Screen>
      )}
    </LoadedScreen>
  );
}
