import base from '@nextzen/config/eslint';

export default [...base, { ignores: ['.expo/**', '.expo-export-check/**', 'expo-env.d.ts'] }];
