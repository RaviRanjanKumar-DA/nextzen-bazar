import {
  formatDateTimeIST,
  formatINR,
  upiLink,
  type LedgerLine,
  type PartnerAccount,
  type VendorStatus,
} from '@nextzen/shared';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { NeedLogin, Notice, openUrl, Row } from './bits';
import { useI18n } from './i18n';
import { PagedList } from './lists';
import { useAction, usePages } from './load';
import { useSession } from './session';
import { useTheme } from './theme';
import { Button, Card, Field, Txt } from './ui';

/** Where an application stands: waiting, refused or suspended. */
export function StateCard({
  title,
  text,
  status,
}: {
  title: string;
  text: string;
  status: VendorStatus;
}) {
  const { c } = useTheme();
  return (
    <Card
      style={{ borderLeftWidth: 5, borderLeftColor: status === 'pending' ? c.accent : c.danger }}
    >
      <Txt weight="700">{title}</Txt>
      <Txt muted>{text}</Txt>
    </Card>
  );
}

/** Numbers of the day in two columns. */
export function Tiles({
  items,
}: {
  items: { label: string; value: string | number; onPress?: () => void }[];
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {items.map((i) => (
        <Pressable
          key={i.label}
          disabled={!i.onPress}
          accessibilityRole={i.onPress ? 'button' : undefined}
          onPress={i.onPress}
          style={{ width: '48%' }}
        >
          <Card style={{ flex: 1 }}>
            <Txt size="sm" muted>
              {i.label}
            </Txt>
            <Txt size="2xl" weight="700">
              {i.value}
            </Txt>
          </Card>
        </Pressable>
      ))}
    </View>
  );
}

/** Open for work or not, with the button to change it. */
export function OpenSwitch({
  on,
  text,
  action,
  busy,
  onPress,
}: {
  on: boolean;
  text: string;
  action: string;
  busy: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt weight="700" color={on ? c.success : c.danger} style={{ flex: 1 }}>
        ● {text}
      </Txt>
      <Button
        small
        variant={on ? 'outline' : 'primary'}
        title={action}
        busy={busy}
        onPress={onPress}
      />
    </Row>
  );
}

/** The 4-digit code the customer tells, and the button that needs it. */
export function CodeForm({
  label,
  action,
  busy,
  onCode,
  children,
}: {
  label: string;
  action: string;
  busy: boolean;
  onCode: (code: string) => void;
  children?: ReactNode;
}) {
  const [code, setCode] = useState('');
  return (
    <View style={{ gap: 10 }}>
      {children}
      <Field
        label={label}
        keyboardType="number-pad"
        maxLength={4}
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
        style={{ textAlign: 'center', letterSpacing: 8, fontSize: 22 }}
      />
      <Button title={action} busy={busy} disabled={code.length < 4} onPress={() => onCode(code)} />
    </View>
  );
}

function UpiForm({
  base,
  value,
  onSaved,
}: {
  base: string;
  value: string | null;
  onSaved: () => unknown;
}) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [upiId, setUpiId] = useState(value ?? '');
  const [saved, setSaved] = useState(false);
  return (
    <Card>
      <Field
        label={t('payouts.upi')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        value={upiId}
        onChangeText={(v) => {
          setSaved(false);
          setUpiId(v);
        }}
      />
      <Txt size="sm" muted>
        {t('payouts.upiHint')}
      </Txt>
      <Notice kind="error">{error}</Notice>
      {saved && <Notice kind="ok">{t('admin.saved')}</Notice>}
      <Button
        small
        variant="outline"
        style={{ alignSelf: 'flex-start' }}
        title={t('common.save')}
        busy={busy}
        disabled={!upiId.trim()}
        onPress={() =>
          void run(async () => {
            await api.put(`${base}/account/upi`, { upiId: upiId.trim() });
            setSaved(true);
            onSaved();
          })
        }
      />
    </Card>
  );
}

type AccountPage = PartnerAccount & { items: LedgerLine[] };
/** What a shop (base /vendor) or worker (base /provider) owes or is owed, and how to pay. */
export function PartnerAccountScreen({ base }: { base: '/vendor' | '/provider' }) {
  return (
    <NeedLogin>
      <Account base={base} />
    </NeedLogin>
  );
}
function Account({ base }: { base: '/vendor' | '/provider' }) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { user } = useSession();
  const pages = usePages<LedgerLine, AccountPage>(
    `${base}-account`,
    async (api, page) => {
      const a = await api.get<PartnerAccount>(`${base}/account`, { query: { page } });
      return { ...a, items: a.lines };
    },
    { fresh: true },
  );
  const a = pages.last;
  const owe = a ? Math.max(0, -a.balancePaise) : 0;
  const key = owe ? 'youOwe' : a?.balancePaise ? 'weOwe' : 'even';
  return (
    <PagedList
      pages={pages}
      header={
        a ? (
          <View style={{ gap: 12 }}>
            <Card>
              <Txt muted>{t(`payouts.${key}`)}</Txt>
              <Txt size="2xl" weight="800">
                {formatINR(Math.abs(a.balancePaise))}
              </Txt>
              <Txt muted>{t(`payouts.${key}Text`)}</Txt>
              {!!owe &&
                (a.payTo ? (
                  <>
                    <Button
                      title={t('payouts.payNow')}
                      onPress={() =>
                        openUrl(
                          upiLink(
                            a.payTo!.upiId,
                            a.payTo!.name || 'NextZen Bazar',
                            owe,
                            user?.phone ?? 'NextZen',
                          ),
                        )
                      }
                    />
                    <Txt size="sm">{t('payouts.payTo', { upi: a.payTo.upiId })}</Txt>
                  </>
                ) : (
                  <Txt size="sm">{t('payouts.payCall')}</Txt>
                ))}
              {a.balancePaise > 0 && !a.upiId && <Notice kind="error">{t('payouts.noUpi')}</Notice>}
            </Card>
            <UpiForm base={base} value={a.upiId} onSaved={pages.reload} />
            <Txt size="lg" weight="700">
              {t('payouts.lines')}
            </Txt>
          </View>
        ) : undefined
      }
      empty={<Txt muted>{t('payouts.none')}</Txt>}
      render={(l) => (
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Txt weight="600">
              {t(`payouts.${l.kind}`)}
              {l.ref ? ` · ${l.ref}` : ''}
            </Txt>
            <Txt size="sm" muted>
              {formatDateTimeIST(l.createdAt, locale)}
              {l.note ? ` · ${l.note}` : ''}
            </Txt>
          </View>
          <Txt weight="600" color={l.amountPaise < 0 ? c.danger : c.success}>
            {l.amountPaise < 0 ? '−' : '+'} {formatINR(Math.abs(l.amountPaise))}
          </Txt>
        </Row>
      )}
    />
  );
}
