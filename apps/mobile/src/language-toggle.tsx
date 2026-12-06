import { LOCALES } from '@nextzen/i18n';
import { Pressable, Text, View } from 'react-native';
import { useI18n } from './i18n';
import { useTheme } from './theme';

export function LanguageToggle() {
  const { locale, setLocale, t } = useI18n();
  const { c } = useTheme();
  return (
    <View
      accessibilityLabel={t('language.label')}
      style={{
        flexDirection: 'row',
        borderWidth: 1,
        borderColor: c.border,
        borderRadius: 999,
        padding: 2,
        marginRight: 12,
      }}
    >
      {LOCALES.map((l) => (
        <Pressable
          key={l}
          accessibilityRole="button"
          accessibilityState={{ selected: locale === l }}
          onPress={() => setLocale(l)}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: locale === l ? c.primary : 'transparent',
          }}
        >
          <Text style={{ color: locale === l ? c.onPrimary : c.textMuted, fontWeight: '600' }}>
            {t(`language.${l}`)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
