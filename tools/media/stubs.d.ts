// Type stubs so the native adapter can be compiled for the Node tests without React Native installed in this context.
declare module 'react-native' {
  export const Platform: { OS: string };
  export const Linking: { openSettings(): Promise<void> };
}
declare module 'livekit-client';
declare module '@react-native-async-storage/async-storage';
declare const require: (id: string) => any;
