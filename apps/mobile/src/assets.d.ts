// Metro turns image imports into an asset reference React Native's <Image> understands.
declare module '*.png' {
  const value: import('react-native').ImageSourcePropType;
  export default value;
}
