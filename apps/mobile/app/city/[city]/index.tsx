import {
  cityName,
  DIRECTORY_GROUPS,
  telLink,
  type DirectoryItem,
  type DirectoryResults,
  type DirectorySummary,
} from '@nextzen/shared';
import type { MessageKey } from '@nextzen/i18n';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Choice, Empty, LoadedScreen, openUrl, Row } from '@/bits';
import { addressLine, directionsUrl } from '@/directory';
import { Credit } from '@/directory-credit';
import { useI18n } from '@/i18n';
import { formatPhone } from '@/lib/format';
import { PagedList } from '@/lists';
import { useLoad, usePages } from '@/load';
import { useTheme } from '@/theme';
import { Button, Card, Field, Txt } from '@/ui';

export default function CityDirectory() {
  const { city } = useLocalSearchParams<{ city: string }>();
  const load = useLoad(
    `city-${city}`,
    (a) => a.get<DirectorySummary>(`/directory/${encodeURIComponent(city)}`, { auth: false }),
    { open: true },
  );
  return <LoadedScreen load={load}>{(s) => <Search key={s.slug} s={s} />}</LoadedScreen>;
}

function Search({ s }: { s: DirectorySummary }) {
  const { t, locale } = useI18n();
  const { c, radius } = useTheme();
  const params = useLocalSearchParams<{ q?: string; category?: string }>();
  const [text, setText] = useState(params.q ?? '');
  const [q, setQ] = useState(params.q ?? '');
  const [category, setCategory] = useState(params.category ?? '');
  const [area, setArea] = useState('');
  const searching = Boolean(q || category || area);
  const query = { q: q || undefined, category: category || undefined, area: area || undefined };
  const found = usePages<DirectoryItem, DirectoryResults>(
    searching ? `places-${s.slug}-${JSON.stringify(query)}` : null,
    (a, page) => a.get(`/directory/${s.slug}/listings`, { auth: false, query: { ...query, page } }),
    { open: true },
  );
  const city = cityName(s, locale);
  const pages = searching ? found : { ...found, items: [], last: null, error: null };
  const chosen = s.categories.find((k) => k.slug === category);

  const header = (
    <View style={{ gap: 12 }}>
      <Txt size="xl" weight="700">
        {chosen
          ? `${chosen.icon} ${cityName(chosen, locale)}, ${city}`
          : t('directory.heading', { city })}
      </Txt>
      <Field
        label={t('directory.searchLabel')}
        placeholder={t('directory.placeholder')}
        returnKeyType="search"
        maxLength={80}
        value={text}
        onChangeText={setText}
        onSubmitEditing={() => setQ(text.trim())}
      />
      {!!s.areas.length && (
        <Choice
          scroll
          options={[
            { value: '', label: t('directory.allAreas') },
            ...s.areas.map((a) => ({ value: a.nameEn, label: cityName(a, locale) })),
          ]}
          value={area}
          onChange={setArea}
        />
      )}
      {searching && (
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt weight="600" style={{ flex: 1 }}>
            {found.last?.total ? t('directory.results', { total: found.last.total }) : ''}
            {found.last?.fuzzy ? ` · ${t('directory.fuzzy')}` : ''}
          </Txt>
          <Button
            small
            variant="outline"
            title={t('directory.clear')}
            onPress={() => {
              setText('');
              setQ('');
              setCategory('');
              setArea('');
            }}
          />
        </Row>
      )}
    </View>
  );
  const browse = (
    <View style={{ gap: 16 }}>
      <Txt muted>{t('directory.intro', { total: s.total })}</Txt>
      {DIRECTORY_GROUPS.map((g) => {
        const list = s.categories.filter((k) => k.group === g && k.count > 0);
        if (!list.length) return null;
        const label = `directory.group${g[0]!.toUpperCase()}${g.slice(1)}` as MessageKey;
        return (
          <View key={g} style={{ gap: 8 }}>
            <Txt size="lg" weight="700">
              {t(label)}
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {list.map((k) => (
                <Pressable
                  key={k.slug}
                  accessibilityRole="button"
                  onPress={() => setCategory(k.slug)}
                  style={{
                    width: '48.5%',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    padding: 10,
                    borderRadius: radius.md,
                    backgroundColor: c.surfaceAlt,
                  }}
                >
                  <Txt size="xl">{k.icon}</Txt>
                  <Txt size="sm" weight="600" style={{ flex: 1 }}>
                    {cityName(k, locale)}
                  </Txt>
                  <Txt size="sm" muted>
                    {k.count}
                  </Txt>
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}
      <Credit />
    </View>
  );
  return (
    <>
      <Stack.Screen options={{ title: city }} />
      <PagedList
        pages={pages}
        header={header}
        empty={
          searching ? (
            <Empty icon="🔍" title={t('directory.none')} text={t('directory.noneHint')} />
          ) : (
            browse
          )
        }
        footer={searching && !!found.items?.length ? <Credit /> : undefined}
        render={(i) => <Place i={i} city={s.slug} cityNameEn={s.nameEn} />}
      />
    </>
  );
}

function Place({ i, city, cityNameEn }: { i: DirectoryItem; city: string; cityNameEn: string }) {
  const { t, locale } = useI18n();
  return (
    <Card>
      <Txt size="sm" muted>
        {i.category.icon} {cityName(i.category, locale)}
      </Txt>
      <Pressable accessibilityRole="link" onPress={() => router.push(`/city/${city}/${i.id}`)}>
        <Txt size="lg" weight="700">
          {i.name}
        </Txt>
        <Txt muted>{addressLine(i, locale) || t('directory.noAddress')}</Txt>
      </Pressable>
      <Row style={{ flexWrap: 'wrap' }}>
        {i.phone && (
          <Button
            small
            title={`📞 ${formatPhone(i.phone)}`}
            label={`${t('directory.call')}: ${i.name}`}
            onPress={() => openUrl(telLink(i.phone!))}
          />
        )}
        <Button
          small
          variant="outline"
          title={t('directory.directions')}
          label={`${t('directory.directions')}: ${i.name}`}
          onPress={() => openUrl(directionsUrl(i, cityNameEn))}
        />
      </Row>
    </Card>
  );
}
