import {
  cityName,
  MAX_IMAGES,
  parseRupees,
  type CategoryView,
  type ProductInput,
  type VendorProduct,
} from '@nextzen/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Choice, LoadedScreen, NeedLogin, Notice, Photo, Row } from '@/bits';
import { useI18n } from '@/i18n';
import { useAction, useLoad } from '@/load';
import { PhotoButtons } from '@/photo-upload';
import { useSession } from '@/session';
import { Button, Card, Field, Screen, Txt } from '@/ui';

type Size = { key: string; id?: string; label: string; mrp: string; price: string; stock: string };
type Status = ProductInput['status'];
let sizeKey = 0;
const blank = (): Size => ({ key: `n${++sizeKey}`, label: '', mrp: '', price: '', stock: '' });

/** /vendor/products/new adds one, /vendor/products/<id> changes it. */
export default function EditProduct() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Kept while editing: coming back to this screen must not throw away what was typed.
  const load = useLoad(id, async (a) => {
    const [categories, product] = await Promise.all([
      a.get<CategoryView[]>('/shop/categories', { auth: false }),
      id === 'new' ? null : a.get<VendorProduct>(`/vendor/products/${encodeURIComponent(id)}`),
    ]);
    return { categories, product };
  });
  return (
    <NeedLogin>
      <LoadedScreen load={load}>{(d) => <Editor {...d} />}</LoadedScreen>
    </NeedLogin>
  );
}

function Editor({
  categories,
  product: p,
}: {
  categories: CategoryView[];
  product: VendorProduct | null;
}) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const act = useAction();
  const photo = useAction();
  const [name, setName] = useState(p?.name ?? '');
  const [nameHi, setNameHi] = useState(p?.nameHi ?? '');
  const [brand, setBrand] = useState(p?.brand ?? '');
  const [description, setDescription] = useState(p?.description ?? '');
  const [categoryId, setCategoryId] = useState(p?.categoryId ?? '');
  const [status, setStatus] = useState<Status>(
    !p ? 'active' : p.status === 'blocked' ? 'hidden' : p.status,
  );
  const [images, setImages] = useState(p?.imageIds ?? []);
  const [sizes, setSizes] = useState<Size[]>(
    p?.variants.map((v) => ({
      key: v.id,
      id: v.id,
      label: v.label,
      mrp: String(v.mrpPaise / 100),
      price: String(v.pricePaise / 100),
      stock: String(v.stock),
    })) ?? [blank()],
  );
  const edit = (key: string, change: Partial<Size>) =>
    setSizes((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));

  const save = () => {
    const variants = [];
    for (const r of sizes) {
      const mrpPaise = parseRupees(r.mrp || r.price);
      const pricePaise = parseRupees(r.price);
      if (!mrpPaise || !pricePaise) return act.setError(t('vendor.badPrice'));
      if (pricePaise > mrpPaise) return act.setError(t('vendor.priceAboveMrp'));
      variants.push({
        ...(r.id ? { id: r.id } : {}),
        label: r.label,
        mrpPaise,
        pricePaise,
        stock: Number(r.stock || 0),
      });
    }
    const body: ProductInput = {
      name,
      nameHi,
      brand,
      description,
      categoryId,
      status,
      imageIds: images,
      variants,
    };
    void act
      .run(() =>
        p ? api.put(`/vendor/products/${p.id}`, body) : api.post('/vendor/products', body),
      )
      .then((ok) => {
        if (!ok) return;
        if (router.canGoBack()) router.back();
        else router.replace('/vendor/products');
      });
  };

  return (
    <Screen
      footer={
        <>
          <Notice kind="error">{act.error}</Notice>
          <Button
            title={t('common.save')}
            busy={act.busy}
            disabled={name.trim().length < 3 || !categoryId || photo.busy}
            onPress={save}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: t(p ? 'vendor.editProduct' : 'vendor.addProduct') }} />
      {p?.status === 'blocked' && <Notice kind="error">{t('vendor.blockedText')}</Notice>}
      <Card>
        <Txt weight="700">{t('vendor.photos')}</Txt>
        <Row style={{ flexWrap: 'wrap' }}>
          {images.map((id) => (
            <View key={id} style={{ alignItems: 'center' }}>
              <Photo id={id} icon="" size={92} />
              <Button
                small
                variant="link"
                title={t('admin.remove')}
                onPress={() => setImages(images.filter((x) => x !== id))}
              />
            </View>
          ))}
        </Row>
        {images.length < MAX_IMAGES && (
          <PhotoButtons
            act={photo}
            onPhoto={async (blob) => {
              const f = await api.post<{ id: string }>('/files/images', blob);
              setImages((all) => [...all, f.id]);
            }}
          />
        )}
        <Notice kind="error">{photo.error}</Notice>
        <Txt size="sm" muted>
          {t('vendor.photoHint')}
        </Txt>
      </Card>
      <Card style={{ gap: 12 }}>
        <Field label={t('vendor.name')} maxLength={140} value={name} onChangeText={setName} />
        <Field label={t('vendor.nameHi')} maxLength={140} value={nameHi} onChangeText={setNameHi} />
        <Choice
          label={t('vendor.category')}
          options={categories.map((k) => ({
            value: k.id,
            label: `${k.icon} ${cityName(k, locale)}`,
          }))}
          value={categoryId}
          onChange={setCategoryId}
        />
        <Field label={t('vendor.brand')} maxLength={80} value={brand} onChangeText={setBrand} />
        <Field
          label={t('admin.description')}
          multiline
          maxLength={4000}
          value={description}
          onChangeText={setDescription}
          style={{ minHeight: 90, paddingVertical: 10, textAlignVertical: 'top' }}
        />
      </Card>
      <Card style={{ gap: 14 }}>
        <Txt weight="700">{t('vendor.sizes')}</Txt>
        <Txt size="sm" muted>
          {t('vendor.sizesHint')}
        </Txt>
        {sizes.map((r) => (
          <View key={r.key} style={{ gap: 8 }}>
            <Field
              label={t('vendor.size')}
              placeholder="1 kg"
              maxLength={60}
              value={r.label}
              onChangeText={(label) => edit(r.key, { label })}
            />
            <Row style={{ alignItems: 'flex-end' }}>
              {(['price', 'mrp', 'stock'] as const).map((k) => (
                <View key={k} style={{ flex: 1 }}>
                  <Field
                    label={t(`vendor.${k}`)}
                    keyboardType={k === 'stock' ? 'number-pad' : 'decimal-pad'}
                    maxLength={k === 'stock' ? 6 : 10}
                    value={r[k]}
                    onChangeText={(v) =>
                      edit(r.key, { [k]: k === 'stock' ? v.replace(/\D/g, '') : v })
                    }
                  />
                </View>
              ))}
            </Row>
            {sizes.length > 1 && (
              <Button
                small
                variant="link"
                style={{ alignSelf: 'flex-start' }}
                title={t('admin.remove')}
                onPress={() => setSizes(sizes.filter((x) => x.key !== r.key))}
              />
            )}
          </View>
        ))}
        {sizes.length < 30 && (
          <Button
            small
            variant="outline"
            style={{ alignSelf: 'flex-start' }}
            title={`+ ${t('vendor.addSize')}`}
            onPress={() => setSizes([...sizes, blank()])}
          />
        )}
      </Card>
      <Choice
        label={t('vendor.visibility')}
        options={(['active', 'hidden', 'draft'] as const).map((s) => ({
          value: s,
          label: t(`vendor.status_${s}`),
          off: s === 'active' && p?.status === 'blocked',
        }))}
        value={status}
        onChange={setStatus}
      />
    </Screen>
  );
}
