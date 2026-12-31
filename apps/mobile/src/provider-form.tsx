import {
  cityName,
  LAUNCH_CITIES,
  type ProviderProfileInput,
  type ProviderView,
  type ServiceCategoryCard,
} from '@nextzen/shared';
import { useState } from 'react';
import { Image, View, type TextInputProps } from 'react-native';
import { Check, Choice, fileUrl, Notice } from './bits';
import { useI18n } from './i18n';
import { useAction, useLoad } from './load';
import { PhotoButtons } from './photo-upload';
import { useSession } from './session';
import { useSite } from './site';
import { useTheme } from './theme';
import { Button, Card, Field, Txt } from './ui';

type Key = 'name' | 'about' | 'phone' | 'addressLine' | 'pincode' | 'experienceYears';
type Props = { onSaved: (p: ProviderView) => void };

export function ProviderForm({ provider: p, onSaved }: Props & { provider: ProviderView | null }) {
  const { t, locale } = useI18n();
  const { api, user } = useSession();
  const { city, cities } = useSite();
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const pinOf = (slug: string) => LAUNCH_CITIES.find((c) => c.slug === slug)?.pincode ?? '';
  const [f, setF] = useState<Record<Key | 'city', string>>({
    name: p?.name ?? user?.name ?? '',
    about: p?.about ?? '',
    phone: (p?.phone ?? user?.phone ?? '').replace(/^\+91/, ''),
    city: p?.city ?? city.slug,
    addressLine: p?.addressLine ?? '',
    pincode: p?.pincode ?? pinOf(city.slug),
    experienceYears: String(p?.experienceYears ?? ''),
  });
  const [skills, setSkills] = useState<string[]>(p?.skills.map((s) => s.id) ?? []);
  // Staff checked the ID for the name, city and kind of work: only they can change those.
  const locked = p?.status === 'approved';
  const cats = useLoad(locked ? null : `skills-${f.city}`, (a) =>
    a.get<ServiceCategoryCard[]>('/services/categories', { query: { city: f.city } }),
  );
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
  const save = () =>
    void run(async () => {
      const body: ProviderProfileInput = {
        ...f,
        experienceYears: Number(f.experienceYears || 0),
        categoryIds: skills,
      };
      const r = await api.put<{ provider: ProviderView }>('/provider', body);
      setSaved(true);
      onSaved(r.provider);
    });
  return (
    <Card style={{ gap: 12 }}>
      {locked ? (
        <>
          <Txt weight="700">
            {p.name} · {cityName({ nameEn: p.cityNameEn, nameHi: p.cityNameHi }, locale)}
          </Txt>
          <Txt>{p.skills.map((s) => `${s.icon} ${cityName(s, locale)}`).join(', ')}</Txt>
          <Txt size="sm" muted>
            {t('provider.locked')}
          </Txt>
        </>
      ) : (
        <>
          {text('name', t('provider.name'), { maxLength: 120, autoComplete: 'name' })}
          <Choice
            label={t('shop.city')}
            options={cities.map((c) => ({ value: c.slug, label: cityName(c, locale) }))}
            value={f.city}
            onChange={(slug) => setF({ ...f, city: slug, pincode: pinOf(slug) })}
          />
          <Txt weight="600">{t('provider.skills')}</Txt>
          <Notice kind="error">{cats.error}</Notice>
          {(cats.data ?? p?.skills ?? []).map((s) => {
            const on = skills.includes(s.id);
            return (
              <Check
                key={s.id}
                on={on}
                onPress={() => setSkills(on ? skills.filter((x) => x !== s.id) : [...skills, s.id])}
              >
                <Txt>
                  {s.icon} {cityName(s, locale)}
                </Txt>
              </Check>
            );
          })}
        </>
      )}
      {text('phone', t('auth.phoneLabel'), { maxLength: 14, keyboardType: 'phone-pad' })}
      {text('experienceYears', t('provider.experience'), {
        maxLength: 2,
        keyboardType: 'number-pad',
      })}
      {text('addressLine', t('provider.address'), { maxLength: 250 })}
      {text('pincode', t('address.pincode'), { maxLength: 6, keyboardType: 'number-pad' })}
      {text('about', t('provider.about'), { maxLength: 500, multiline: true })}
      <Notice kind="error">{error}</Notice>
      {saved && <Notice kind="ok">{t('admin.saved')}</Notice>}
      <Button
        title={t(p ? 'common.save' : 'provider.apply')}
        busy={busy}
        disabled={!skills.length}
        onPress={save}
      />
    </Card>
  );
}

/** The worker's face: customers see who will come, once staff compared it with the ID. */
export function FaceCard({ provider: p, onSaved }: Props & { provider: ProviderView }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { api } = useSession();
  const act = useAction();
  return (
    <Card>
      <Txt weight="700">{t('workerPhoto.title')}</Txt>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        {p.photoId && (
          <Image
            source={{ uri: fileUrl(p.photoId) }}
            accessibilityLabel={t('workerPhoto.alt', { name: p.name })}
            style={{ width: 96, height: 96, borderRadius: 14, backgroundColor: c.surfaceAlt }}
          />
        )}
        <Txt color={p.photoChecked ? c.success : c.textMuted} style={{ flex: 1 }}>
          {t(
            !p.photoId
              ? 'workerPhoto.text'
              : p.photoChecked
                ? 'workerPhoto.ok'
                : 'workerPhoto.waiting',
          )}
        </Txt>
      </View>
      <PhotoButtons
        act={act}
        front
        onPhoto={async (blob) =>
          onSaved((await api.post<{ provider: ProviderView }>('/provider/photo', blob)).provider)
        }
      />
      <Notice kind="error">{act.error}</Notice>
    </Card>
  );
}
