// The player's standing chat choices, stored on this device only.
//  - typed:  typed messages are OFF until the player turns them on. Reactions and preset phrases always work.
//  - filter: hide swear words in messages received (on by default).
//  - muted:  players this person has muted; nothing from them is shown, and they are not told.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'chessverse.chat.v1';
const MAX_MUTED = 500;

export type ChatPrefs = { typed: boolean; filter: boolean; muted: string[] };

export const DEFAULT_CHAT_PREFS: ChatPrefs = { typed: false, filter: true, muted: [] };

/** Anything stored on the device may be old or damaged: always come out with usable settings. */
export function sanitizeChatPrefs(raw: unknown): ChatPrefs {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<ChatPrefs>;
  return {
    typed: p.typed === true,
    filter: p.filter !== false,
    muted: Array.isArray(p.muted) ? p.muted.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length < 80).slice(-MAX_MUTED) : [],
  };
}

export async function loadChatPrefs(): Promise<ChatPrefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? sanitizeChatPrefs(JSON.parse(raw)) : DEFAULT_CHAT_PREFS;
  } catch {
    return DEFAULT_CHAT_PREFS;
  }
}

export async function saveChatPrefs(prefs: ChatPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(sanitizeChatPrefs(prefs)));
  } catch {
    // Not saved: the choice only lasts for this session. Nothing else depends on it.
  }
}
