import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useTheme } from './theme';

export function Screen({ children }: { children: ReactNode }) {
  const { c, spacing } = useTheme();
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={{ padding: spacing[4], gap: spacing[4] }}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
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

type Variant = 'primary' | 'outline' | 'link';
export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  busy,
}: {
  title: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  busy?: boolean;
}) {
  const { c, radius, touchTarget, fontSize } = useTheme();
  const bg = variant === 'primary' ? c.primary : variant === 'outline' ? c.surface : 'transparent';
  const fg = variant === 'primary' ? c.onPrimary : variant === 'outline' ? c.text : c.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: touchTarget,
        borderRadius: radius.md,
        backgroundColor: pressed && variant === 'primary' ? c.primaryHover : bg,
        borderWidth: variant === 'outline' ? 1 : 0,
        borderColor: c.border,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
        opacity: disabled ? 0.5 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={{ color: fg, fontSize: fontSize.base, fontWeight: '600' }}>{title}</Text>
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
}: {
  children: ReactNode;
  muted?: boolean;
  size?: 'xs' | 'sm' | 'base' | 'lg' | 'xl' | '2xl';
  weight?: '400' | '600' | '700' | '800';
  color?: string;
}) {
  const { c, fontSize } = useTheme();
  return (
    <Text
      style={{
        color: color ?? (muted ? c.textMuted : c.text),
        fontSize: fontSize[size],
        lineHeight: fontSize[size] * 1.5, // Devanagari needs room for matras
        fontWeight: weight,
      }}
    >
      {children}
    </Text>
  );
}
