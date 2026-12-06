import { colors, fontSize, radius, spacing, touchTarget } from '@nextzen/ui-tokens';
import { useColorScheme } from 'react-native';

/** Design tokens for React Native: colours follow the phone's light/dark setting. */
export function useTheme() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return { c: colors[scheme], scheme, spacing, radius, fontSize, touchTarget } as const;
}
