// Browser build: pictures are made with a canvas (raster.ts) and shared with the Web Share API (share.ts), so the phone-only
// modules (react-native-view-shot, expo-sharing) are deliberately not pulled into the website bundle.
import type { RefObject } from 'react';

export async function captureCardFile(_ref: RefObject<unknown>): Promise<string> {
  throw new Error('Not used in the browser');
}

export async function shareCardFile(_uri: string): Promise<'shared' | 'unavailable'> {
  return 'unavailable';
}
