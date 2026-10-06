import { useEffect } from 'react';
import { Platform } from 'react-native';

// Keeps the screen on while a timed game is live (a screen that locks after 30s mid-game would be
// both annoying and a missed-move risk). It is released the moment the game ends, the screen
// unmounts, or the app goes to the background. Loaded defensively like lib/power.ts.

type KeepAwakeModule = {
  activateKeepAwakeAsync: (tag?: string) => Promise<void>;
  deactivateKeepAwake: (tag?: string) => Promise<void>;
};

let KeepAwake: KeepAwakeModule | null = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    KeepAwake = require('expo-keep-awake') as KeepAwakeModule;
  } catch {
    KeepAwake = null;
  }
}

const TAG = 'chessverse-live-game';

export function useKeepScreenAwake(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !KeepAwake) return;
    KeepAwake.activateKeepAwakeAsync(TAG).catch(() => {});
    return () => {
      KeepAwake?.deactivateKeepAwake(TAG).catch(() => {});
    };
  }, [enabled]);
}
