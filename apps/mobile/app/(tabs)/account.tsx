import { cityName, isStaff, telLink, whatsappLink } from '@nextzen/shared';
import { type Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Switch, View } from 'react-native';
import { Notice, openUrl, Row } from '@/bits';
import { CityPicker } from '@/city-picker';
import { useI18n } from '@/i18n';
import { formatPhone } from '@/lib/format';
import { useAction } from '@/load';
import { useSession } from '@/session';
import { SITE_URL, useSite } from '@/site';
import { useTheme } from '@/theme';
import { Button, Card, Field, Screen, Txt } from '@/ui';

function Item({ icon, title, onPress }: { icon: string; title: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        justifyContent: 'center',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Row style={{ gap: 12 }}>
        <Txt size="lg">{icon}</Txt>
        <Txt weight="600" style={{ flex: 1 }}>
          {title}
        </Txt>
        <Txt muted>›</Txt>
      </Row>
    </Pressable>
  );
}

export default function Account() {
  const { t, locale } = useI18n();
  const { status, user, logout } = useSession();
  const { site, city } = useSite();
  const go = (to: Href) => () => router.push(to);
  const web = (path: string) => () => openUrl(SITE_URL + path);
  const roles = user?.roles ?? [];
  const contact = site?.contact;

  return (
    <Screen>
      {status === 'loading' ? (
        <ActivityIndicator />
      ) : status === 'out' ? (
        <Card>
          <Txt size="lg" weight="700">
            {t('auth.loginTitle')}
          </Txt>
          <Button title={t('auth.login')} onPress={go('/login')} />
        </Card>
      ) : (
        <Profile />
      )}

      {status === 'in' && (
        <Card>
          <Item icon="📦" title={t('nav.orders')} onPress={go('/orders')} />
          <Item icon="🛠️" title={t('bookings.title')} onPress={go('/bookings')} />
          <Item icon="🔔" title={t('alerts.title')} onPress={go('/alerts')} />
          <Item icon="📍" title={t('address.title')} onPress={go('/account/addresses')} />
        </Card>
      )}

      <Card>
        <Txt weight="700">{t('mobile.working')}</Txt>
        <Item
          icon="🏪"
          title={t(roles.includes('vendor') ? 'mobile.myShop' : 'mobile.openShop')}
          onPress={go('/vendor')}
        />
        <Item
          icon="🧰"
          title={t(roles.includes('provider') ? 'mobile.myWork' : 'mobile.joinWork')}
          onPress={go('/provider')}
        />
        <Item icon="➕" title={t('directory.addTitle')} onPress={web('/city/add')} />
        {isStaff(roles) && <Item icon="🗂️" title={t('admin.title')} onPress={web('/admin')} />}
      </Card>

      <Card>
        <CityPicker />
        <Item
          icon="🔎"
          title={t('directory.heading', { city: cityName(city, locale) })}
          onPress={go(`/city/${city.slug}`)}
        />
      </Card>

      <Card>
        {contact?.phone && (
          <Item
            icon="📞"
            title={t('support.callUs', { phone: formatPhone(contact.phone) })}
            onPress={() => openUrl(telLink(contact.phone!))}
          />
        )}
        {contact?.whatsapp && (
          <Item
            icon="💬"
            title={t('support.whatsapp')}
            onPress={() => openUrl(whatsappLink(contact.whatsapp!))}
          />
        )}
        <Item icon="📄" title={t('mobile.policies')} onPress={web('/terms')} />
      </Card>
      {status === 'in' && (
        <Button title={t('auth.logout')} variant="outline" onPress={() => void logout()} />
      )}
      <Txt size="xs" muted>
        {t('support.rights', { year: new Date().getFullYear(), owner: t('app.name') })}
      </Txt>
    </Screen>
  );
}

function Profile() {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { api, user, reloadUser } = useSession();
  const { busy, error, run } = useAction();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState<boolean | null>(null);
  // The app was started without a connection: ask again when this page opens.
  useEffect(() => {
    if (!user) void reloadUser().catch(() => undefined);
  }, [user, reloadUser]);
  if (!user) return <ActivityIndicator color={c.primary} />;

  const save = () =>
    void run(async () => {
      await api.auth.updateProfile({
        name: name.trim(),
        email: email.trim(),
        locale,
      });
      await reloadUser();
      setEditing(false);
    });
  const alertsOn = whatsapp ?? user.whatsappAlerts;
  return (
    <Card style={{ gap: 12 }}>
      {editing ? (
        <>
          <Field
            label={t('account.name')}
            autoComplete="name"
            maxLength={120}
            value={name}
            onChangeText={setName}
          />
          <Field
            label={t('account.email')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            value={email}
            onChangeText={setEmail}
          />
          <Row>
            <Button
              title={t('account.saveProfile')}
              busy={busy}
              disabled={name.trim().length < 2}
              onPress={save}
            />
            <Button title={t('common.cancel')} variant="link" onPress={() => setEditing(false)} />
          </Row>
        </>
      ) : (
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Txt size="xl" weight="700">
              {user.name || t('account.title')}
            </Txt>
            <Txt muted>{formatPhone(user.phone) || user.email}</Txt>
          </View>
          <Button
            small
            variant="outline"
            title={t('account.edit')}
            onPress={() => {
              setName(user.name ?? '');
              setEmail(user.email ?? '');
              setEditing(true);
            }}
          />
        </Row>
      )}
      {user.phone && (
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt style={{ flex: 1 }}>{t('whatsapp.alertsTitle')}</Txt>
          <Switch
            accessibilityLabel={t('whatsapp.alertsTitle')}
            value={alertsOn}
            disabled={busy}
            trackColor={{ true: c.primary }}
            onValueChange={(on) => {
              setWhatsapp(on);
              void run(() => api.auth.updateProfile({ whatsappAlerts: on })).then((ok) => {
                if (ok) void reloadUser().catch(() => undefined);
                else setWhatsapp(null);
              });
            }}
          />
        </Row>
      )}
      <Notice kind="error">{error}</Notice>
    </Card>
  );
}
