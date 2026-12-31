import { cityName, PRODUCT_SORTS, type CategoryView, type ProductSort } from '@nextzen/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Check, Choice, Empty, Row } from '@/bits';
import { useI18n } from '@/i18n';
import { PagedList } from '@/lists';
import { useLoad } from '@/load';
import { ProductTile, useProducts } from '@/shop';
import { useSite } from '@/site';
import { Button, Card, Field, Txt } from '@/ui';

type Extra = { sort: ProductSort; min: string; max: string; rating: string; inStock: boolean };
const NONE: Extra = { sort: 'popular', min: '', max: '', rating: '', inStock: false };

export default function Shop() {
  const { t, locale } = useI18n();
  const { city: here } = useSite();
  const city = cityName(here, locale);
  const params = useLocalSearchParams<{ q?: string; category?: string }>();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [open, setOpen] = useState(false);
  const [extra, setExtra] = useState(NONE); // in use
  const [draft, setDraft] = useState(NONE); // being changed in the box
  useEffect(() => {
    if (params.q !== undefined) {
      setText(params.q);
      setQ(params.q);
    }
    if (params.category !== undefined) setCategory(params.category);
  }, [params.q, params.category]);

  const categories = useLoad(
    'categories',
    (a) => a.get<CategoryView[]>('/shop/categories', { auth: false }),
    { open: true },
  );
  const whole = (s: string) => s.replace(/\D/g, '') || undefined;
  const pages = useProducts({
    city: here.slug,
    q: q || undefined,
    category: category || undefined,
    sort: extra.sort,
    minRupees: whole(extra.min),
    maxRupees: whole(extra.max),
    rating: extra.rating || undefined,
    inStock: extra.inStock ? '1' : undefined,
  });
  const filtered = Boolean(
    q || category || extra.min || extra.max || extra.rating || extra.inStock,
  );
  const clear = () => {
    setText('');
    setQ('');
    setCategory('');
    setExtra(NONE);
    setDraft(NONE);
  };
  const chosen = categories.data?.find((k) => k.slug === category);

  return (
    <PagedList
      pages={pages}
      columns={2}
      render={(p) => <ProductTile p={p} />}
      header={
        <View style={{ gap: 12, marginBottom: 4 }}>
          <Field
            label={t('common.search')}
            placeholder={t('shop.searchPlaceholder')}
            returnKeyType="search"
            maxLength={100}
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => setQ(text.trim())}
          />
          <Choice
            scroll
            options={[
              { value: '', label: t('shop.all') },
              ...(categories.data ?? []).map((k) => ({
                value: k.slug,
                label: `${k.icon} ${cityName(k, locale)}`,
              })),
            ]}
            value={category}
            onChange={setCategory}
          />
          <Txt size="xl" weight="700">
            {q
              ? t('shop.resultsFor', { q })
              : chosen
                ? t('shop.categoryIn', { category: cityName(chosen, locale), city })
                : t('shop.allIn', { city })}
          </Txt>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt muted style={{ flex: 1 }}>
              {!pages.last?.total
                ? ''
                : pages.last.fuzzy
                  ? t('shop.fuzzy')
                  : t('shop.found', { count: pages.last.total })}
            </Txt>
            <Button
              small
              variant="outline"
              title={t('shop.filters')}
              onPress={() => setOpen(!open)}
            />
          </Row>
          {open && (
            <Card style={{ gap: 14 }}>
              <Choice
                label={t('shop.sort')}
                options={PRODUCT_SORTS.map((s) => ({ value: s, label: t(`shop.sort_${s}`) }))}
                value={draft.sort}
                onChange={(sort) => setDraft({ ...draft, sort })}
              />
              <Row>
                {(['min', 'max'] as const).map((k) => (
                  <View key={k} style={{ flex: 1 }}>
                    <Field
                      label={t(`shop.${k}Price`)}
                      keyboardType="number-pad"
                      maxLength={7}
                      value={draft[k]}
                      onChangeText={(v) => setDraft({ ...draft, [k]: v })}
                    />
                  </View>
                ))}
              </Row>
              <Choice
                label={t('shop.rating')}
                options={['', '4', '3', '2'].map((r) => ({
                  value: r,
                  label: r ? t('shop.ratingUp', { rating: r }) : t('shop.anyRating'),
                }))}
                value={draft.rating}
                onChange={(rating) => setDraft({ ...draft, rating })}
              />
              <Check
                on={draft.inStock}
                onPress={() => setDraft({ ...draft, inStock: !draft.inStock })}
              >
                <Txt>{t('shop.inStockOnly')}</Txt>
              </Check>
              <Button
                title={t('shop.apply')}
                onPress={() => {
                  setExtra(draft);
                  setOpen(false);
                }}
              />
            </Card>
          )}
        </View>
      }
      empty={
        <Empty
          icon={filtered ? '🔍' : '🛍️'}
          title={filtered ? t('shop.noneFound') : t('shop.noneYet', { city })}
          text={t(filtered ? 'shop.noneFoundText' : 'shop.noneYetText')}
        >
          {filtered && <Button title={t('shop.clearFilters')} variant="outline" onPress={clear} />}
        </Empty>
      }
    />
  );
}
