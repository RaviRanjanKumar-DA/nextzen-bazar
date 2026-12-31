import { cityName, LAUNCH_CITIES, type VendorProfileInput, type VendorView } from '@nextzen/shared';
import { useState } from 'react';
import type { TextInputProps } from 'react-native';
import { Choice, Notice } from './bits';
import { useI18n } from './i18n';
import { useAction } from './load';
import { useSession } from './session';
import { useSite } from './site';
import { Button, Card, Field, Txt } from './ui';

type Key = keyof VendorProfileInput;

export function ShopForm({
  vendor,
  onSaved,
}: {
  vendor: VendorView | null;
  onSaved: (v: VendorView) => void;
}) {
  const { t, locale } = useI18n();
  const { api, user } = useSession();
  const { city, cities } = useSite();
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const pinOf = (slug: string) => LAUNCH_CITIES.find((c) => c.slug === slug)?.pincode ?? '';
  const [f, setF] = useState<Record<Key, string>>({
    shopName: vendor?.shopName ?? '',
    description: vendor?.description ?? '',
    ownerName: vendor?.ownerName ?? user?.name ?? '',
    phone: (vendor?.phone ?? user?.phone ?? '').replace(/^\+91/, ''),
    city: vendor?.city ?? city.slug,
    addressLine: vendor?.addressLine ?? '',
    pincode: vendor?.pincode ?? pinOf(city.slug),
    gstin: vendor?.gstin ?? '',
    fssai: vendor?.fssai ?? '',
  });
  const text = (key: Key, label: string, props: TextInputProps = {}) => (
    <Field
      label={label}
      {...props}
      value={f[key]}
      onChangeText={(v) => {
        setSaved(false);
        setF({ ...f, [key]: v });
      }}
    />
  );
  return (
    <Card style={{ gap: 12 }}>
      {text('shopName', t('vendor.shopName'), { maxLength: 100 })}
      {text('description', t('vendor.about'), { maxLength: 500, multiline: true })}
      {text('ownerName', t('vendor.owner'), { maxLength: 120, autoComplete: 'name' })}
      {text('phone', t('auth.phoneLabel'), { maxLength: 14, keyboardType: 'phone-pad' })}
      {vendor?.status !== 'approved' && (
        <Choice
          label={t('shop.city')}
          options={cities.map((c) => ({ value: c.slug, label: cityName(c, locale) }))}
          value={f.city}
          onChange={(slug) => setF({ ...f, city: slug, pincode: pinOf(slug) })}
        />
      )}
      {text('addressLine', t('vendor.address'), { maxLength: 250 })}
      {text('pincode', t('address.pincode'), { maxLength: 6, keyboardType: 'number-pad' })}
      {text('gstin', t('vendor.gstin'), { maxLength: 15, autoCapitalize: 'characters' })}
      {text('fssai', t('vendor.fssai'), { maxLength: 14, keyboardType: 'number-pad' })}
      <Txt size="sm" muted>
        {t('vendor.fssaiHint')}
      </Txt>
      <Notice kind="error">{error}</Notice>
      {saved && <Notice kind="ok">{t('admin.saved')}</Notice>}
      <Button
        title={t(vendor ? 'common.save' : 'vendor.apply')}
        busy={busy}
        onPress={() =>
          void run(async () => {
            const r = await api.put<{ vendor: VendorView }>('/vendor', f);
            setSaved(true);
            onSaved(r.vendor);
          })
        }
      />
    </Card>
  );
}
