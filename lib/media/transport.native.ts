// The phone side of the LiveKit (WebRTC) adapter. It is loaded lazily:
//
//  * `require` happens inside createTransport(), inside try/catch, the first time a game asks for live media (a moment
//    after the game starts, never at app start). In Expo Go, or a build made before the packages were added, the
//    native WebRTC module does not exist, the require throws, and createTransport() returns null: the session reports
//    "unavailable" and the app carries on exactly as before.
//  * Expo's Metro treats a require inside try/catch as optional, so a missing package cannot break bundling either.
//
// The adapter itself (events, subscriptions, publishing) lives in livekitTransport.ts and is shared with the browser.
import { Platform } from 'react-native';
import { LiveKitTransport, type Lk, type PlatformHooks } from './livekitTransport';
import type { Transport } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
let cached: Lk | null | undefined;

export function loadLiveKit(): Lk | null {
  if (cached !== undefined) return cached;
  try {
    const rn = require('@livekit/react-native');
    const client = require('livekit-client');
    rn.registerGlobals();
    cached = { rn, client };
  } catch {
    cached = null;
  }
  return cached;
}

function phoneHooks(lk: Lk): PlatformHooks {
  return {
    startAudio: () => lk.rn.AudioSession.startAudioSession(),
    stopAudio: () => lk.rn.AudioSession.stopAudioSession(),
    muteAudio: (pub, muted) => pub.setEnabled(!muted),
  };
}

export function createTransport(): Transport | null {
  if (Platform.OS === 'web') return null;
  const lk = loadLiveKit();
  return lk ? new LiveKitTransport(lk, phoneHooks(lk)) : null;
}
