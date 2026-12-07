import { useEffect } from 'react';
import { Platform } from 'react-native';

// Browser tab title alerts: while the Chessverse tab is in the background the title tells you when something needs
// you ("● Your move · Chessverse", "(2) Challenges · Chessverse"), like a chat app's unread counter. The normal title
// comes back as soon as you return to the tab. Does nothing on iOS / Android.

type Key = 'move' | 'challenge';
const ORDER: Key[] = ['move', 'challenge']; // when several apply, the first one wins
const alerts: Partial<Record<Key, string>> = {};
let baseTitle: string | null = null;
let listening = false;

function isWeb(): boolean {
  return Platform.OS === 'web' && typeof document !== 'undefined';
}

function apply(): void {
  if (!isWeb()) return;
  if (baseTitle === null) baseTitle = document.title || 'Chessverse';
  const key = ORDER.find((k) => alerts[k]);
  document.title = key && document.hidden ? `${alerts[key]} · ${baseTitle}` : baseTitle;
}

function listen(): void {
  if (listening || !isWeb()) return;
  listening = true;
  document.addEventListener('visibilitychange', apply);
}

/** Pass a short text while something needs the player; pass null (or '') when it is dealt with. */
export function useWebTitleAlert(key: Key, text: string | null): void {
  useEffect(() => {
    if (!isWeb()) return;
    listen();
    if (text) alerts[key] = text;
    else delete alerts[key];
    apply();
    return () => {
      delete alerts[key];
      apply();
    };
  }, [key, text]);
}
