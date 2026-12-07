// Phone apps: takes a picture of the on-screen card and hands it to the phone's share sheet (WhatsApp status, Instagram,
// TikTok, X, Messages, Save to Photos, ...). The browser build uses capture.web.ts instead (canvas + Web Share).
//
// Both native modules are loaded on demand and defensively (like lib/keepAwake.ts): an app build made before they were
// added just reports "unavailable" and the caller falls back to sharing text + link - it never crashes at start-up.
import type { RefObject } from 'react';

type ViewShot = typeof import('react-native-view-shot');
type Sharing = typeof import('expo-sharing');

/** PNG of the card view as a local file (view-shot "tmpfile"). Throws if the native module is missing or the capture fails. */
export async function captureCardFile(ref: RefObject<unknown>): Promise<string> {
  let mod: ViewShot;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('react-native-view-shot') as ViewShot;
  } catch {
    throw new Error('Picture sharing needs the newest build of the app');
  }
  return mod.captureRef(ref as RefObject<never>, { format: 'png', quality: 1, result: 'tmpfile' });
}

/** Opens the share sheet for a picture file. 'unavailable' when the sharing module is missing or the device has no sharing. */
export async function shareCardFile(uri: string): Promise<'shared' | 'unavailable'> {
  let Sharing: Sharing;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Sharing = require('expo-sharing') as Sharing;
  } catch {
    return 'unavailable';
  }
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  await Sharing.shareAsync(uri, {
    mimeType: 'image/png',
    UTI: 'public.png',
    dialogTitle: 'Share your Chessverse highlight',
  });
  return 'shared';
}
