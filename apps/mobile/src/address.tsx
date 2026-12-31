import { cityName, LAUNCH_CITIES, type AddressInput, type AddressView } from '@nextzen/shared';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Check, Choice, Notice, Row } from './bits';
import { useI18n } from './i18n';
import { formatPhone } from './lib/format';
import { useAction, useLoad } from './load';
import { useSession } from './session';
import { useSite } from './site';
import { Button, Field, Txt } from './ui';

const pinOf = (city: string) => LAUNCH_CITIES.find((c) => c.slug === city)?.pincode ?? '';

export function AddressForm({
  address,
  onSaved,
  onCancel,
}: {
  address?: AddressView;
  onSaved: (a: AddressView) => void;
  onCancel?: () => void;
}) {
  const { t, locale } = useI18n();
  const { api, user } = useSession();
  const { city, cities } = useSite();
  const { busy, error, run } = useAction();
  const [f, setF] = useState<AddressInput>({
    type: address?.type ?? 'home',
    name: address?.name ?? user?.name ?? '',
    phone: (address?.phone ?? user?.phone ?? '').replace(/^\+91/, ''),
    line1: address?.line1 ?? '',
    line2: address?.line2 ?? '',
    landmark: address?.landmark ?? '',
    city: address?.city ?? city.slug,
    pincode: address?.pincode ?? pinOf(city.slug),
    isDefault: address?.isDefault ?? false,
  });
  const set = (v: Partial<AddressInput>) => setF((old) => ({ ...old, ...v }));
  const save = () =>
    void run(async () =>
      onSaved(
        address
          ? await api.put<AddressView>(`/addresses/${address.id}`, f)
          : await api.post<AddressView>('/addresses', f),
      ),
    );
  return (
    <View style={{ gap: 12 }}>
      <Field
        label={t('address.name')}
        autoComplete="name"
        maxLength={120}
        value={f.name}
        onChangeText={(name) => set({ name })}
      />
      <Field
        label={t('auth.phoneLabel')}
        keyboardType="phone-pad"
        autoComplete="tel"
        maxLength={14}
        value={f.phone}
        onChangeText={(phone) => set({ phone })}
      />
      <Field
        label={t('address.line1')}
        autoComplete="street-address"
        maxLength={200}
        value={f.line1}
        onChangeText={(line1) => set({ line1 })}
      />
      <Field
        label={t('address.landmark')}
        maxLength={120}
        value={f.landmark ?? ''}
        onChangeText={(landmark) => set({ landmark })}
      />
      <Choice
        label={t('shop.city')}
        options={cities.map((c) => ({ value: c.slug, label: cityName(c, locale) }))}
        value={f.city}
        onChange={(slug) => set({ city: slug, pincode: pinOf(slug) })}
      />
      <Field
        label={t('address.pincode')}
        keyboardType="number-pad"
        autoComplete="postal-code"
        maxLength={6}
        value={f.pincode}
        onChangeText={(pincode) => set({ pincode })}
      />
      <Choice
        label={t('address.type')}
        options={(['home', 'work', 'other'] as const).map((k) => ({
          value: k,
          label: t(`address.${k}`),
        }))}
        value={f.type ?? 'home'}
        onChange={(type) => set({ type })}
      />
      <Notice kind="error">{error}</Notice>
      <Row>
        <Button title={t('address.save')} busy={busy} onPress={save} />
        {onCancel && <Button title={t('common.cancel')} variant="link" onPress={onCancel} />}
      </Row>
    </View>
  );
}

export function AddressText({ a }: { a: AddressView }) {
  const { t } = useI18n();
  return (
    <View>
      <Txt weight="600">
        {a.name} · {t(`address.${a.type}`)}
      </Txt>
      <Txt muted>
        {[a.line1, a.line2, a.landmark, a.cityName].filter(Boolean).join(', ')} {a.pincode}
      </Txt>
      <Txt muted>{formatPhone(a.phone)}</Txt>
    </View>
  );
}

/** The customer's saved addresses with one chosen (the default first). */
export function useAddresses() {
  const {
    data: list,
    error,
    reload,
  } = useLoad('addresses', (a) => a.get<AddressView[]>('/addresses'));
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  return {
    list,
    error,
    reload,
    address: list?.find((a) => a.id === picked) ?? list?.[0],
    pick: setPicked,
    adding: adding || (!!list && !list.length),
    setAdding,
  };
}

export function AddressPicker(p: ReturnType<typeof useAddresses>) {
  const { t } = useI18n();
  if (!p.list) return p.error ? <Notice kind="error">{p.error}</Notice> : <ActivityIndicator />;
  if (p.adding)
    return (
      <AddressForm
        onSaved={(a) => {
          void p.reload().then(() => {
            p.pick(a.id);
            p.setAdding(false);
          });
        }}
        {...(p.list.length ? { onCancel: () => p.setAdding(false) } : {})}
      />
    );
  return (
    <View style={{ gap: 10 }}>
      {p.list.map((a) => (
        <Check key={a.id} radio on={a.id === p.address?.id} onPress={() => p.pick(a.id)}>
          <AddressText a={a} />
        </Check>
      ))}
      <Button
        small
        variant="outline"
        style={{ alignSelf: 'flex-start' }}
        title={t('address.add')}
        onPress={() => p.setAdding(true)}
      />
    </View>
  );
}
