import type { MessageKey } from '@nextzen/i18n';
import {
  discountPercent,
  formatDateTimeIST,
  formatINR,
  telLink,
  type BookingStatus,
  type OrderStatus,
  type ReturnStatus,
} from '@nextzen/shared';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useI18n } from './i18n';
import { useAction } from './load';
import { API_URL, useSession } from './session';
import { useTheme } from './theme';
import { Button, Card, Field, Screen, Txt, type Refresh } from './ui';

export const fileUrl = (id: string) => `${API_URL}/v1/files/${id}`;
/** Opens a call, map, chat or web page. A phone without a fitting app just does nothing. */
export const openUrl = (url: string) => void Linking.openURL(url).catch(() => undefined);

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, style]}>{children}</View>
  );
}

/** Label on the left, amount on the right. */
export function Line({
  label,
  value,
  bold,
  color,
}: {
  label: string;
  value: string;
  bold?: boolean;
  color?: string;
}) {
  const look = { weight: bold ? '700' : '400', size: bold ? 'lg' : 'base' } as const;
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <Txt {...look} color={color} style={{ flexShrink: 1 }}>
        {label}
      </Txt>
      <Txt {...look} color={color}>
        {value}
      </Txt>
    </Row>
  );
}

/** Product photo, or the category's picture when there is none. */
export function Photo({ id, icon, size }: { id: string | null; icon: string; size?: number }) {
  const { c, radius } = useTheme();
  const box: ViewStyle = size ? { width: size, height: size } : { width: '100%', aspectRatio: 1 };
  return (
    <View
      style={[
        box,
        {
          borderRadius: radius.md,
          backgroundColor: c.surfaceAlt,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        },
      ]}
    >
      {id ? (
        <Image
          source={{ uri: fileUrl(id) }}
          resizeMode="contain"
          style={{ width: '100%', height: '100%' }}
        />
      ) : (
        <Text style={{ fontSize: size ? size * 0.45 : 52 }}>{icon}</Text>
      )}
    </View>
  );
}

export function Price({
  pricePaise,
  mrpPaise,
  large,
}: {
  pricePaise: number;
  mrpPaise: number;
  large?: boolean;
}) {
  const { t } = useI18n();
  const { c } = useTheme();
  const off = discountPercent(mrpPaise, pricePaise);
  return (
    <Row style={{ flexWrap: 'wrap', columnGap: 6, rowGap: 0, alignItems: 'baseline' }}>
      <Txt size={large ? '2xl' : 'lg'} weight="700">
        {formatINR(pricePaise)}
      </Txt>
      {mrpPaise > pricePaise && (
        <Txt size="sm" muted style={{ textDecorationLine: 'line-through' }}>
          {formatINR(mrpPaise)}
        </Txt>
      )}
      {off > 0 && (
        <Txt size="sm" weight="600" color={c.success}>
          {t('shop.off', { percent: off })}
        </Txt>
      )}
    </Row>
  );
}

export function Rating({ value, count }: { value: number | null; count?: number }) {
  const { t } = useI18n();
  const { c } = useTheme();
  if (!value) return null;
  return (
    <View
      accessible
      accessibilityLabel={t('shop.ratingOf', { rating: value })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
    >
      <Txt
        size="sm"
        weight="600"
        color={c.surface}
        style={{
          backgroundColor: c.success,
          borderRadius: 6,
          paddingHorizontal: 6,
          overflow: 'hidden',
        }}
      >
        {value} ★
      </Txt>
      {count !== undefined && (
        <Txt size="sm" muted>
          ({count})
        </Txt>
      )}
    </View>
  );
}

type Tone = 'new' | 'info' | 'ok' | 'bad' | 'off';
export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { c } = useTheme();
  const color = { new: c.onAccent, info: c.info, ok: c.success, bad: c.danger, off: c.textMuted };
  return (
    <Txt
      size="sm"
      weight="600"
      color={color[tone]}
      style={{
        backgroundColor: tone === 'new' ? c.accent : c.surfaceAlt,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 2,
        overflow: 'hidden',
      }}
    >
      {children}
    </Txt>
  );
}
const TONE: Record<OrderStatus | BookingStatus | ReturnStatus, Tone> = {
  payment_pending: 'new',
  placed: 'new',
  requested: 'new',
  accepted: 'info',
  packed: 'info',
  out_for_delivery: 'info',
  assigned: 'info',
  on_the_way: 'info',
  in_progress: 'info',
  approved: 'info',
  delivered: 'ok',
  completed: 'ok',
  rejected: 'bad',
  cancelled: 'off',
};
export function StatusChip(
  p:
    | { of: 'orders'; status: OrderStatus }
    | { of: 'bookings'; status: BookingStatus }
    | { of: 'returns'; status: ReturnStatus },
) {
  const { t } = useI18n();
  return <Chip tone={TONE[p.status]}>{t(`${p.of}.${p.status}` as MessageKey)}</Chip>;
}

export function Notice({ kind, children }: { kind: 'ok' | 'error'; children: ReactNode }) {
  const { c } = useTheme();
  if (!children) return null;
  return (
    <Txt alert weight="600" color={kind === 'ok' ? c.success : c.danger}>
      {children}
    </Txt>
  );
}

export function Empty({
  icon,
  title,
  text,
  children,
}: {
  icon: string;
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  const { c, radius } = useTheme();
  return (
    <View
      style={{
        alignItems: 'center',
        gap: 12,
        paddingVertical: 40,
        paddingHorizontal: 16,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: c.border,
      }}
    >
      <Text style={{ fontSize: 48 }}>{icon}</Text>
      <Txt size="lg" weight="700" style={{ textAlign: 'center' }}>
        {title}
      </Txt>
      {text && (
        <Txt muted style={{ textAlign: 'center' }}>
          {text}
        </Txt>
      )}
      {children}
    </View>
  );
}

/** Shown while there is nothing to show yet: a spinner, or what went wrong. */
export function Waiting({ error, retry }: { error: string | null; retry: () => unknown }) {
  const { t } = useI18n();
  const { c } = useTheme();
  if (!error) return <ActivityIndicator color={c.primary} style={{ marginVertical: 40 }} />;
  return (
    <Empty icon="📡" title={error}>
      <Button title={t('common.retry')} variant="outline" onPress={() => void retry()} />
    </Empty>
  );
}

/** A page for logged-in people. Others are asked to log in, and come back here afterwards. */
export function NeedLogin({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { status } = useSession();
  if (status === 'in') return children;
  if (status === 'loading')
    return <ActivityIndicator color={c.primary} style={{ marginVertical: 40 }} />;
  return (
    <Screen>
      <Empty icon="👤" title={t('auth.loginTitle')}>
        <Button title={t('auth.login')} onPress={() => router.push('/login')} />
      </Empty>
    </Screen>
  );
}

/** One screen made from one loaded thing. */
export function LoadedScreen<D>({
  load,
  children,
}: {
  load: {
    data: D | null;
    error: string | null;
    missing: boolean;
    reload: () => unknown;
    pull: Refresh;
  };
  children: (data: D) => ReactNode;
}) {
  const { t } = useI18n();
  if (load.data) return children(load.data);
  return (
    <Screen pull={load.pull}>
      {load.missing ? (
        <Empty icon="🔍" title={t('errors.notFound')} />
      ) : (
        <Waiting error={load.error} retry={load.reload} />
      )}
    </Screen>
  );
}

/** Choose one: a row of buttons that wraps, or scrolls sideways. */
export function Choice<V extends string>({
  options,
  value,
  onChange,
  label,
  scroll,
}: {
  options: readonly { value: V; label: string; off?: boolean }[];
  value: V | null;
  onChange: (v: V) => void;
  label?: string;
  scroll?: boolean;
}) {
  const { c } = useTheme();
  const pills = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable
        key={o.value}
        accessibilityRole="radio"
        accessibilityState={{ checked: on, disabled: o.off }}
        disabled={o.off}
        onPress={() => onChange(o.value)}
        style={{
          minHeight: 40,
          justifyContent: 'center',
          borderRadius: 999,
          borderWidth: 1,
          borderColor: on ? c.primary : c.border,
          backgroundColor: on ? c.primary : c.surface,
          paddingHorizontal: 14,
          opacity: o.off ? 0.45 : 1,
        }}
      >
        <Txt size="sm" weight="600" color={on ? c.onPrimary : c.text}>
          {o.label}
        </Txt>
      </Pressable>
    );
  });
  const box = { flexDirection: 'row', gap: 8 } as const;
  return (
    <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {label && <Txt weight="600">{label}</Txt>}
      {scroll ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={{ marginHorizontal: -16 }}
          contentContainerStyle={[box, { paddingHorizontal: 16 }]}
        >
          {pills}
        </ScrollView>
      ) : (
        <View style={[box, { flexWrap: 'wrap' }]}>{pills}</View>
      )}
    </View>
  );
}

/** A box to tick, or one of several to pick when `radio`. */
export function Check({
  on,
  onPress,
  children,
  disabled,
  radio,
}: {
  on: boolean;
  onPress: () => void;
  children: ReactNode;
  disabled?: boolean;
  radio?: boolean;
}) {
  const { c, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole={radio ? 'radio' : 'checkbox'}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        gap: 12,
        minHeight: 44,
        padding: 12,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: on ? c.primary : c.border,
        backgroundColor: on ? c.surfaceAlt : c.surface,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          marginTop: 1,
          borderRadius: radio ? 11 : 5,
          borderWidth: 2,
          borderColor: on ? c.primary : c.textMuted,
          backgroundColor: on ? c.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {on && (
          <Text style={{ color: c.onPrimary, fontSize: 13, lineHeight: 16, fontWeight: '800' }}>
            {radio ? '●' : '✓'}
          </Text>
        )}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

export interface Step {
  key: string;
  label: string;
  time?: string;
}
/** Progress from top to bottom: every step up to `at` is done. */
export function Steps({ steps, at }: { steps: readonly Step[]; at: number }) {
  const { locale } = useI18n();
  const { c } = useTheme();
  return (
    <Card style={{ gap: 0 }}>
      {steps.map((s, i) => {
        const done = i <= at;
        return (
          <View key={s.key} style={{ flexDirection: 'row', gap: 12, minHeight: 44 }}>
            <View style={{ alignItems: 'center', width: 24 }}>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: done ? c.success : c.border,
                }}
              >
                <Text style={{ color: c.surface, fontWeight: '800', fontSize: 13 }}>
                  {done ? '✓' : ''}
                </Text>
              </View>
              {i < steps.length - 1 && (
                <View
                  style={{ flex: 1, width: 3, backgroundColor: i < at ? c.success : c.border }}
                />
              )}
            </View>
            <View style={{ flex: 1, paddingBottom: 10 }}>
              <Txt weight={i === at ? '700' : '400'} muted={!done}>
                {s.label}
              </Txt>
              {s.time && (
                <Txt size="sm" muted>
                  {formatDateTimeIST(s.time, locale)}
                </Txt>
              )}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/** The 4-digit code a customer tells at the door. */
export function CodeCard({ title, text, code }: { title: string; text: string; code: string }) {
  const { c } = useTheme();
  return (
    <Card style={{ backgroundColor: c.surfaceAlt, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        <Txt weight="700">{title}</Txt>
        <Txt size="sm" muted>
          {text}
        </Txt>
      </View>
      <Text
        testID="code"
        accessibilityLabel={code.split('').join(' ')}
        style={{ fontSize: 30, fontWeight: '800', letterSpacing: 4, color: c.text }}
      >
        {code}
      </Text>
    </Card>
  );
}

/** Asks for a reason before something is cancelled or refused. */
export function ReasonForm({
  label,
  action,
  busy,
  onSubmit,
  onCancel,
}: {
  label: string;
  action: string;
  busy: boolean;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');
  return (
    <Card>
      <Field label={label} value={reason} onChangeText={setReason} maxLength={255} autoFocus />
      <Row>
        <Button
          title={action}
          busy={busy}
          disabled={reason.trim().length < 3}
          onPress={() => onSubmit(reason.trim())}
        />
        <Button title={t('common.back')} variant="link" onPress={onCancel} />
      </Row>
    </Card>
  );
}

/** Stars first; the comment box shows once a star is chosen. */
export function RateForm({
  label,
  onSend,
}: {
  label: string;
  onSend: (r: { rating: number; comment: string }) => Promise<unknown>;
}) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { busy, error, run } = useAction();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  return (
    <View style={{ gap: 8 }}>
      <Row style={{ flexWrap: 'wrap' }}>
        <Txt muted>{label}</Txt>
        <Row style={{ gap: 0 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityState={{ checked: rating === n }}
              accessibilityLabel={t('shop.ratingOf', { rating: n })}
              onPress={() => setRating(n)}
              style={{ paddingHorizontal: 5 }}
            >
              <Text style={{ fontSize: 30, color: n <= rating ? c.accent : c.border }}>★</Text>
            </Pressable>
          ))}
        </Row>
      </Row>
      {rating > 0 && (
        <>
          <Field
            label={t('orders.comment')}
            value={comment}
            onChangeText={setComment}
            maxLength={1000}
          />
          <Button
            title={t('orders.send')}
            small
            busy={busy}
            style={{ alignSelf: 'flex-start' }}
            onPress={() => void run(() => onSend({ rating, comment }))}
          />
        </>
      )}
      <Notice kind="error">{error}</Notice>
    </View>
  );
}

export function CallButton({ phone, title }: { phone: string; title: string }) {
  return <Button title={`📞 ${title}`} variant="outline" onPress={() => openUrl(telLink(phone))} />;
}

/** A tappable card in a list. */
export function LinkCard({ onPress, children }: { onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <Card>{children}</Card>
    </Pressable>
  );
}
