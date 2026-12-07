// The player's standing choices for live media, stored on the device only: whether voice & video is on at all, and
// which opponents they have blocked.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'chessverse.media.v1';
const MAX_BLOCKED = 500;

/** Where the floating window sits (fractions of the free space, see bubbleLayout.ts) and whether it is the small bubble. The default is top right, just under the opponent bar: the opponent's half of the board, which nobody needs at the start. */
export type BubblePrefs = { fx: number; fy: number; minimized: boolean };

export type MediaPrefs = { standby: boolean; blocked: string[]; bubble?: BubblePrefs };

export const DEFAULT_BUBBLE: BubblePrefs = { fx: 1, fy: 0.28, minimized: false };

export const DEFAULT_PREFS: MediaPrefs = { standby: true, blocked: [] };

const unit = (n: unknown, fallback: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback);

/** Anything stored on the device may be old or damaged: always come out with a usable position. */
export function sanitizeBubble(raw: unknown): BubblePrefs {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Partial<BubblePrefs>;
  return {
    fx: unit(b.fx, DEFAULT_BUBBLE.fx),
    fy: unit(b.fy, DEFAULT_BUBBLE.fy),
    minimized: typeof b.minimized === 'boolean' ? b.minimized : DEFAULT_BUBBLE.minimized,
  };
}

export async function loadMediaPrefs(): Promise<MediaPrefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<MediaPrefs>;
    return {
      standby: typeof p.standby === 'boolean' ? p.standby : true,
      blocked: Array.isArray(p.blocked) ? p.blocked.filter((x): x is string => typeof x === 'string').slice(0, MAX_BLOCKED) : [],
      bubble: p.bubble === undefined ? undefined : sanitizeBubble(p.bubble),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function saveMediaPrefs(prefs: MediaPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...prefs, blocked: prefs.blocked.slice(-MAX_BLOCKED) }));
  } catch {
    // Not saved: the choice only lasts for this session. Nothing else depends on it.
  }
}
