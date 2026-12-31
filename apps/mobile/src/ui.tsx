import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './theme';

export type Refresh = { refreshing: boolean; refresh: () => void };

/** A scrolling page. `footer` stays at the bottom, `pull` adds pull-to-refresh. */
export function Screen({
  children,
  footer,
  pull,
}: {
  children: ReactNode;
  footer?: ReactNode;
  pull?: Refresh;
}) {
  const { c, spacing } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={top + 56} // the header
      style={{ flex: 1, backgroundColor: c.bg }}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: spacing[4],
          paddingBottom: spacing[6] + (footer ? 0 : bottom),
          gap: spacing[4],
        }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          pull && <RefreshControl refreshing={pull.refreshing} onRefresh={pull.refresh} />
        }
      >
        {children}
      </ScrollView>
      {footer && (
        <View
          style={{
            padding: spacing[3],
            paddingBottom: spacing[3] + bottom,
            gap: spacing[2],
            backgroundColor: c.surface,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: c.border,
          }}
        >
          {footer}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c, radius, spacing } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: c.surface,
          borderColor: c.border,
          borderWidth: StyleSheet.hairlineWidth,
          borderRadius: radius.lg,
          padding: spacing[4],
          gap: spacing[2],
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

type Variant = 'primary' | 'accent' | 'outline' | 'link';
export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  busy,
  small,
  label,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  busy?: boolean;
  small?: boolean;
  label?: string; // for screen readers, when the title alone is not clear
  style?: StyleProp<ViewStyle>;
}) {
  const { c, radius, touchTarget, fontSize } = useTheme();
  const [bg, fg] = {
    primary: [c.primary, c.onPrimary],
    accent: [c.accent, c.onAccent],
    outline: [c.surface, c.text],
    link: ['transparent', c.primary],
  }[variant] as [string, string];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityState={{ disabled: disabled || busy, busy }}
      hitSlop={small ? 4 : undefined}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: small ? 36 : touchTarget,
          borderRadius: radius.md,
          backgroundColor: pressed && variant === 'primary' ? c.primaryHover : bg,
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: c.border,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: small ? 12 : 16,
          paddingVertical: 6,
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text
          style={{
            color: fg,
            fontSize: small ? fontSize.sm : fontSize.base,
            fontWeight: '600',
            textAlign: 'center',
          }}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  invalid,
  ...props
}: TextInputProps & { label: string; invalid?: boolean }) {
  const { c, radius, touchTarget, fontSize } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Txt weight="600">{label}</Txt>
      <TextInput
        placeholderTextColor={c.textMuted}
        accessibilityLabel={label}
        {...props}
        style={[
          {
            minHeight: touchTarget,
            borderWidth: 1,
            borderColor: invalid ? c.danger : c.border,
            borderRadius: radius.md,
            paddingHorizontal: 12,
            color: c.text,
            backgroundColor: c.surface,
            fontSize: fontSize.lg,
            ...(props.multiline ? { paddingVertical: 10 } : {}),
          },
          props.style,
        ]}
      />
    </View>
  );
}

export function Txt({
  children,
  muted,
  size = 'base',
  weight = '400',
  color,
  lines,
  style,
  alert,
}: {
  children: ReactNode;
  lines?: number;
  style?: StyleProp<TextStyle>;
  alert?: boolean; // read out at once by screen readers
  muted?: boolean;
  size?: 'xs' | 'sm' | 'base' | 'lg' | 'xl' | '2xl';
  weight?: '400' | '600' | '700' | '800';
  color?: string;
}) {
  const { c, fontSize } = useTheme();
  return (
    <Text
      numberOfLines={lines}
      accessibilityRole={alert ? 'alert' : undefined}
      style={[
        {
          color: color ?? (muted ? c.textMuted : c.text),
          fontSize: fontSize[size],
          lineHeight: fontSize[size] * 1.5, // Devanagari needs room for matras
          fontWeight: weight,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
