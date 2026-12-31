import { View } from 'react-native';
import { openUrl } from './bits';
import { useI18n } from './i18n';
import { Button, Txt } from './ui';

/** The data licences ask for credit wherever the data is shown. */
export function Credit() {
  const { t } = useI18n();
  return (
    <View style={{ gap: 4 }}>
      <Txt size="xs" muted>
        {t('directory.unverified')} {t('directory.attribution')}
      </Txt>
      <Button
        small
        variant="link"
        title="© OpenStreetMap contributors (ODbL)"
        onPress={() => openUrl('https://www.openstreetmap.org/copyright')}
      />
    </View>
  );
}
