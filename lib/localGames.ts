import AsyncStorage from '@react-native-async-storage/async-storage';
import type { EngineLevel } from './engine';

// Games played against the computer are saved on the device itself (no account, no network),
// so they can be reviewed later even offline.

const KEY = 'chessverse.localGames.v1';
const MAX_GAMES = 50;

export type LocalGame = {
  id: string;
  pgn: string;
  level: EngineLevel;
  playerColor: 'w' | 'b';
  result: 'white' | 'black' | 'draw';
  reason: string;
  moves: number;
  playedAt: string; // ISO date
};

export async function loadLocalGames(): Promise<LocalGame[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalGame[]) : [];
  } catch {
    return [];
  }
}

export async function saveLocalGame(game: Omit<LocalGame, 'id' | 'playedAt'>): Promise<void> {
  try {
    const existing = await loadLocalGames();
    const entry: LocalGame = {
      ...game,
      id: `${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      playedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(KEY, JSON.stringify([entry, ...existing].slice(0, MAX_GAMES)));
  } catch (err) {
    console.warn('Could not save game locally:', err instanceof Error ? err.message : err);
  }
}

// ---- the one unfinished game vs the computer ----------------------------------------------
// Saved after every move, so a phone call, another app, a crash or the OS reclaiming memory never
// loses a game: Home and the Play screen offer "Resume game".

const IN_PROGRESS_KEY = 'chessverse.computerInProgress.v1';

export type InProgressGame = {
  pgn: string;
  level: EngineLevel;
  playerColor: 'w' | 'b';
  startedAt: number;
  moves: number;
};

export async function loadInProgress(): Promise<InProgressGame | null> {
  try {
    const raw = await AsyncStorage.getItem(IN_PROGRESS_KEY);
    if (!raw) return null;
    const g = JSON.parse(raw) as InProgressGame;
    return g && typeof g.pgn === 'string' && g.pgn.length > 0 ? g : null;
  } catch {
    return null;
  }
}

export async function saveInProgress(game: InProgressGame): Promise<void> {
  try {
    await AsyncStorage.setItem(IN_PROGRESS_KEY, JSON.stringify(game));
  } catch (err) {
    console.warn('Could not save the game in progress:', err instanceof Error ? err.message : err);
  }
}

export async function clearInProgress(): Promise<void> {
  try {
    await AsyncStorage.removeItem(IN_PROGRESS_KEY);
  } catch {
    // ignore
  }
}
